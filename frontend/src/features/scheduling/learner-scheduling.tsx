"use client";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlus, Pencil } from "lucide-react";
import { learnerSchedulingService } from "@/services/scheduling";
import { useAuthStore, isAdminRole } from "@/stores/auth";
import { toast } from "@/stores/toast";
import { preferencesSchema, type PreferencesValues } from "@/schemas/scheduling";
import type { Booking, LearnerPreferences } from "@/types/scheduling";
import { WEEKDAYS } from "@/utils/scheduling";
import { getApiError, labelize } from "@/utils/format";
import { Button, Card, EmptyState, ErrorState, Input, Select, Skeleton, Textarea } from "@/components/ui/primitives";
import { CheckboxField, FormError, FormField } from "@/components/forms/fields";
import { Dialog } from "@/components/dialogs/dialog";
import { BookingTable } from "./booking-table";
import { BookingDetail } from "./booking-detail";
import { BookingForm } from "./booking-form";

const HISTORY_TABS = [
  { key: "upcoming", label: "Upcoming" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "rescheduled", label: "Rescheduled" },
  { key: "extra", label: "Extra lessons" },
] as const;
type HistoryTab = typeof HISTORY_TABS[number]["key"];

function filterHistory(bookings: Booking[], tab: HistoryTab): Booking[] {
  const now = Date.now();
  switch (tab) {
    case "upcoming": return bookings.filter((b) => ["scheduled", "confirmed", "rescheduled"].includes(b.status) && new Date(b.end_datetime).getTime() >= now);
    case "completed": return bookings.filter((b) => b.status === "completed" || b.status === "no_show");
    case "cancelled": return bookings.filter((b) => b.status === "cancelled");
    case "rescheduled": return bookings.filter((b) => b.status === "rescheduled" || b.reschedule_count > 0);
    case "extra": return bookings.filter((b) => b.lesson_type === "extra");
  }
}

export function LearnerSchedulingSection({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const user = useAuthStore((s) => s.user);
  const staff = isAdminRole(user?.role);
  const isOwnLearner = user?.role === "learner" && user.learner_id === learnerId;
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<HistoryTab>("upcoming");
  const [selected, setSelected] = useState<Booking | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);

  const balance = useQuery({
    queryKey: ["learner-balance", learnerId],
    queryFn: () => learnerSchedulingService.balance(learnerId),
  });
  const lessons = useQuery({
    queryKey: ["learner-lessons", learnerId],
    queryFn: () => learnerSchedulingService.lessons(learnerId, { page: 1, page_size: 200 }),
  });
  const schedule = useQuery({
    queryKey: ["learner-schedule", learnerId],
    queryFn: () => learnerSchedulingService.schedule(learnerId, { page: 1, page_size: 200 }),
    enabled: lessons.isError,
  });
  const preferences = useQuery({
    queryKey: ["learner-preferences", learnerId],
    queryFn: () => learnerSchedulingService.preferences(learnerId),
    enabled: staff || isOwnLearner, retry: false,
  });
  const allBookings = useMemo(() => {
    const merged = new Map<string, Booking>();
    for (const b of [...(lessons.data ?? []), ...(schedule.data ?? [])]) merged.set(b.id, b);
    return [...merged.values()].sort((a, b) => b.start_datetime.localeCompare(a.start_datetime));
  }, [lessons.data, schedule.data]);
  const visible = filterHistory(allBookings, tab);
  const invalidate = () => {
    for (const key of [["learner-balance", learnerId], ["learner-lessons", learnerId],
      ["learner-schedule", learnerId], ["bookings"], ["scheduling-dashboard"]]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };

  return (
    <Card className="p-5 lg:col-span-2">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-slate-900">Scheduling</h2>
        <div className="flex flex-wrap gap-2">
          {staff || isOwnLearner ? (
            <Button variant="secondary" onClick={() => setPrefsOpen(true)}><Pencil className="h-4 w-4" /> Preferences</Button>
          ) : null}
          {staff ? <Button onClick={() => setBookOpen(true)}><CalendarPlus className="h-4 w-4" /> Book lesson</Button> : null}
        </div>
      </div>
      {isOwnLearner ? (
        <p className="mb-3 text-sm text-slate-500">Your upcoming lessons and balance. To book a new lesson, contact the office — you can request cancellation from a lesson below.</p>
      ) : null}

      {balance.isLoading ? <Skeleton className="mb-4 h-24 w-full" />
        : balance.isError ? <ErrorState message={getApiError(balance.error).detail} onRetry={() => balance.refetch()} />
        : (balance.data ?? []).length === 0 ? (
          <EmptyState title="No lesson balance yet" message="Balance appears once the learner has a confirmed enrollment." />
        ) : (
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Lesson balance">
            {(balance.data ?? []).map((b, idx) => (
              <div key={b.enrollment_id ?? idx} className="rounded-lg bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-800">{b.course_name ?? "Course"}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {b.remaining_lessons === null ? "Pay-per-lesson" : `${b.remaining_lessons} remaining`}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {b.total_lessons !== null ? `${b.total_lessons} total · ` : ""}
                  {b.completed_lessons} completed · {b.upcoming_lessons} upcoming · {b.used_lessons} used
                  <br />{b.cancelled_lessons} cancelled ({b.late_cancelled_lessons} late) · {b.no_show_lessons} no-show
                  <br />{b.extra_lessons} extra ({b.extra_lessons_completed} completed, {b.extra_lessons_upcoming} upcoming)
                </p>
              </div>
            ))}
          </div>
        )}

      {(staff || isOwnLearner) && preferences.data ? (
        <p className="mb-3 text-sm text-slate-600">
          Preferences: {(preferences.data.preferred_days ?? []).map((d) => WEEKDAYS[d]).join(", ") || "any day"}
          {(preferences.data.preferred_time_ranges ?? []).length > 0
            ? ` · ${preferences.data.preferred_time_ranges.map((r) => `${r.start_time.slice(0, 5)}–${r.end_time.slice(0, 5)}`).join(", ")}` : ""}
          {preferences.data.pickup_location ? ` · Pickup: ${preferences.data.pickup_location}` : ""}
          {staff && preferences.data.preferred_instructor_gender ? ` · Instructor preference: ${labelize(preferences.data.preferred_instructor_gender)}` : ""}
        </p>
      ) : null}

      <div className="mb-2 flex flex-wrap gap-1" role="tablist" aria-label="Lesson history">
        {HISTORY_TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === t.key ? "bg-amber-500 text-slate-900" : "text-slate-600 hover:bg-slate-100"}`}>
            {t.label} ({filterHistory(allBookings, t.key).length})
          </button>
        ))}
      </div>
      {lessons.isLoading ? <Skeleton className="h-32 w-full" />
        : lessons.isError && schedule.isError ? <ErrorState message={getApiError(lessons.error).detail} onRetry={() => { lessons.refetch(); schedule.refetch(); }} />
        : visible.length === 0 ? <EmptyState title={`No ${tab} lessons`} />
        : <BookingTable bookings={visible} onSelect={setSelected} />}

      <Dialog open={bookOpen} title={`Book lesson for ${learnerName}`} onClose={() => setBookOpen(false)} wide>
        <BookingForm initial={{ learnerId, learnerName }} onCancel={() => setBookOpen(false)}
          onSuccess={(booking) => { setBookOpen(false); toast.success(`Booking ${booking.booking_code} created.`); invalidate(); }} />
      </Dialog>
      <Dialog open={prefsOpen} title="Scheduling preferences" onClose={() => setPrefsOpen(false)} wide>
        <PreferencesForm learnerId={learnerId} initial={preferences.data} staff={staff}
          onCancel={() => setPrefsOpen(false)}
          onSuccess={() => {
            setPrefsOpen(false); toast.success("Preferences saved.");
            queryClient.invalidateQueries({ queryKey: ["learner-preferences", learnerId] });
          }} />
      </Dialog>
      <Dialog open={Boolean(selected)} title={selected ? `Booking ${selected.booking_code}` : "Booking"} onClose={() => setSelected(null)} wide>
        {selected ? <BookingDetail bookingId={selected.id} onClose={() => setSelected(null)} onChanged={invalidate} /> : null}
      </Dialog>
    </Card>
  );
}

export function PreferencesForm({ learnerId, initial, staff, onCancel, onSuccess }: {
  learnerId: string; initial?: LearnerPreferences; staff: boolean;
  onCancel: () => void; onSuccess: () => void;
}) {
  const [days, setDays] = useState<number[]>(initial?.preferred_days ?? []);
  const [ranges, setRanges] = useState<Array<{ start_time: string; end_time: string }>>(
    (initial?.preferred_time_ranges ?? []).map((r) => ({ start_time: r.start_time.slice(0, 5), end_time: r.end_time.slice(0, 5) })));
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<PreferencesValues>({
    resolver: zodResolver(preferencesSchema),
    defaultValues: {
      pickup_location: initial?.pickup_location ?? "",
      preferred_instructor_gender: initial?.preferred_instructor_gender ?? "",
      special_notes: initial?.special_notes ?? "",
    },
  });
  useEffect(() => {
    if (initial) {
      reset({
        pickup_location: initial.pickup_location ?? "",
        preferred_instructor_gender: initial.preferred_instructor_gender ?? "",
        special_notes: initial.special_notes ?? "",
      });
      setDays(initial.preferred_days ?? []);
      setRanges((initial.preferred_time_ranges ?? []).map((r) => ({ start_time: r.start_time.slice(0, 5), end_time: r.end_time.slice(0, 5) })));
    }
  }, [initial, reset]);

  const save = useMutation({
    mutationFn: (values: PreferencesValues) => learnerSchedulingService.updatePreferences(learnerId, {
      preferred_days: days,
      preferred_time_ranges: ranges.filter((r) => r.start_time && r.end_time)
        .map((r) => ({ start_time: `${r.start_time}:00`, end_time: `${r.end_time}:00` })),
      pickup_location: values.pickup_location?.trim() || null,
      ...(staff ? {
        preferred_instructor_gender: values.preferred_instructor_gender || null,
        special_notes: values.special_notes?.trim() || null,
      } : {}),
    }),
    onSuccess, onError: (e) => setError(getApiError(e).detail),
  });

  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit((v) => { setError(null); save.mutate(v); })}>
      {error ? <FormError message={error} /> : null}
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Preferred days</legend>
        <div className="flex flex-wrap gap-3">
          {WEEKDAYS.map((day, i) => (
            <CheckboxField key={day} label={day.slice(0, 3)} htmlFor={`pref_day_${i}`} checked={days.includes(i)}
              onChange={(e) => setDays((prev) => e.target.checked ? [...prev, i].sort() : prev.filter((d) => d !== i))} />
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Preferred time ranges (Asia/Kolkata)</legend>
        <div className="space-y-2">
          {ranges.map((range, idx) => (
            <div key={idx} className="flex flex-wrap items-center gap-2">
              <Input aria-label={`Preferred start time ${idx + 1}`} type="time" className="w-36" value={range.start_time}
                onChange={(e) => setRanges((r) => r.map((x, i) => i === idx ? { ...x, start_time: e.target.value } : x))} />
              <span aria-hidden>–</span>
              <Input aria-label={`Preferred end time ${idx + 1}`} type="time" className="w-36" value={range.end_time}
                onChange={(e) => setRanges((r) => r.map((x, i) => i === idx ? { ...x, end_time: e.target.value } : x))} />
              <Button type="button" variant="ghost" className="px-2 py-1" aria-label={`Remove time range ${idx + 1}`}
                onClick={() => setRanges((r) => r.filter((_, i) => i !== idx))}>Remove</Button>
            </div>
          ))}
          <Button type="button" variant="secondary" onClick={() => setRanges((r) => [...r, { start_time: "09:00", end_time: "12:00" }])}>
            Add time range
          </Button>
        </div>
      </fieldset>
      <FormField label="Pickup location" htmlFor="pref_pickup" error={errors.pickup_location?.message}>
        <Input id="pref_pickup" {...register("pickup_location")} /></FormField>
      {staff ? (
        <>
          <FormField label="Preferred instructor gender (staff only)" htmlFor="pref_gender" error={errors.preferred_instructor_gender?.message}
            hint="e.g. a woman instructor. Scheduling warns when a slot cannot match this.">
            <Select id="pref_gender" {...register("preferred_instructor_gender")}>
              <option value="">No preference</option>
              {["female", "male", "other", "prefer_not_to_say"].map((g) => <option key={g} value={g}>{labelize(g)}</option>)}
            </Select></FormField>
          <FormField label="Special notes (staff only)" htmlFor="pref_notes" error={errors.special_notes?.message}>
            <Textarea id="pref_notes" rows={3} {...register("special_notes")} /></FormField>
        </>
      ) : (
        <p className="text-xs text-slate-500">Instructor preferences and special notes are recorded by the office — tell them if you need a specific instructor arrangement.</p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting || save.isPending}>Save preferences</Button>
      </div>
    </form>
  );
}
