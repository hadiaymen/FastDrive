"use client";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { schedulingService } from "@/services/scheduling";
import { useSchedulingSettings } from "@/hooks/scheduling";
import { schedulingSettingsSchema, type SchedulingSettingsValues } from "@/schemas/scheduling";
import { toast } from "@/stores/toast";
import { getApiError } from "@/utils/format";
import { Button, Card, DetailRow, ErrorState, Input, Skeleton } from "@/components/ui/primitives";
import { CheckboxField, FormError, FormField } from "@/components/forms/fields";

export function SchedulingSettingsCard({ isOwner }: { isOwner: boolean }) {
  const queryClient = useQueryClient();
  const query = useSchedulingSettings();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<SchedulingSettingsValues>({
    resolver: zodResolver(schedulingSettingsSchema),
    defaultValues: { cancellation_threshold_hours: 4, late_cancellation_counts_as_used: true, no_show_counts_as_used: true, reminder_hours: "24, 2" },
  });
  useEffect(() => {
    if (query.data) {
      reset({
        cancellation_threshold_hours: query.data.cancellation_threshold_hours,
        late_cancellation_counts_as_used: query.data.late_cancellation_counts_as_used,
        no_show_counts_as_used: query.data.no_show_counts_as_used,
        reminder_hours: (query.data.reminder_hours ?? []).join(", "),
      });
    }
  }, [query.data, reset]);
  const save = useMutation({
    mutationFn: (values: SchedulingSettingsValues) => schedulingService.updateSettings({
      cancellation_threshold_hours: Number(values.cancellation_threshold_hours),
      late_cancellation_counts_as_used: values.late_cancellation_counts_as_used,
      no_show_counts_as_used: values.no_show_counts_as_used,
      reminder_hours: values.reminder_hours.trim() === "" ? []
        : values.reminder_hours.split(",").map((s) => Number(s.trim())),
    }),
    onSuccess: () => {
      toast.success("Scheduling policy saved.");
      queryClient.invalidateQueries({ queryKey: ["scheduling-settings"] });
    },
    onError: (e) => setError(getApiError(e).detail),
  });

  return (
    <Card className="mt-6 h-fit p-5">
      <h2 className="mb-3 font-semibold text-slate-900">Scheduling policy</h2>
      {query.isLoading ? <Skeleton className="h-40 w-full" />
        : query.isError ? <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />
        : query.data ? (
          <>
            <dl className="mb-4 divide-y divide-slate-100">
              <DetailRow label="Timezone" value={query.data.timezone} />
              <DetailRow label="External notifications" value={query.data.external_notifications_enabled
                ? "Enabled" : "Not active — external messages are recorded as mock/not sent"} />
            </dl>
            {isOwner ? (
              <form noValidate className="space-y-4" onSubmit={handleSubmit((v) => { setError(null); save.mutate(v); })}>
                {error ? <FormError message={error} /> : null}
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Cancellation threshold (hours)" htmlFor="sched_cancel_hours" required
                    error={errors.cancellation_threshold_hours?.message}
                    hint="Cancelling closer than this to the lesson counts as a late cancellation.">
                    <Input id="sched_cancel_hours" type="number" min="0" step="0.5" {...register("cancellation_threshold_hours")} />
                  </FormField>
                  <FormField label="Reminder hours before lesson" htmlFor="sched_reminders"
                    error={errors.reminder_hours?.message} hint="Comma-separated, e.g. 24, 2">
                    <Input id="sched_reminders" {...register("reminder_hours")} />
                  </FormField>
                </div>
                <CheckboxField label="Late cancellation counts as a used lesson" htmlFor="sched_late_used" {...register("late_cancellation_counts_as_used")} />
                <CheckboxField label="No-show counts as a used lesson" htmlFor="sched_noshow_used" {...register("no_show_counts_as_used")} />
                <div className="flex justify-end">
                  <Button type="submit" loading={isSubmitting || save.isPending}>Save scheduling policy</Button>
                </div>
              </form>
            ) : (
              <dl className="divide-y divide-slate-100">
                <DetailRow label="Cancellation threshold" value={`${query.data.cancellation_threshold_hours} hours`} />
                <DetailRow label="Late cancellation counts as used" value={query.data.late_cancellation_counts_as_used ? "Yes" : "No"} />
                <DetailRow label="No-show counts as used" value={query.data.no_show_counts_as_used ? "Yes" : "No"} />
                <DetailRow label="Reminder hours" value={(query.data.reminder_hours ?? []).join(", ") || "None"} />
              </dl>
            )}
          </>
        ) : null}
    </Card>
  );
}
