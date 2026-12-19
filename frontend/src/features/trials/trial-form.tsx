
"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { trialSchema, type TrialValues } from "@/schemas";
import { trialService } from "@/services";
import { useEnquiryOptions, useLearnerOptions } from "@/hooks/queries";
import { cleanPayload, getApiError } from "@/utils/format";
import type { Trial } from "@/types";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import { FormError, FormField } from "@/components/forms/fields";

export function TrialForm({ initial, presetEnquiryId, presetLearnerId, presetName, presetPhone, onSuccess, onCancel }: {
  initial?: Trial; presetEnquiryId?: string; presetLearnerId?: string; presetName?: string; presetPhone?: string;
  onSuccess: (t: Trial) => void; onCancel: () => void;
}) {
  const enquiries = useEnquiryOptions();
  const learners = useLearnerOptions();
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<TrialValues>({
    resolver: zodResolver(trialSchema),
    defaultValues: initial ? {
      prospect_name: initial.prospect_name, phone_number: initial.phone_number ?? "",
      vehicle_type: initial.vehicle_type, enquiry_id: initial.enquiry_id ?? "", learner_id: initial.learner_id ?? "",
      preferred_date: initial.preferred_date ?? "", preferred_time: initial.preferred_time ?? "",
      pickup_location: initial.pickup_location ?? "", status: initial.status,
      staff_notes: initial.staff_notes ?? "", feedback: initial.feedback ?? "",
      learner_interest: initial.learner_interest === null ? "" : initial.learner_interest ? "yes" : "no",
    } : {
      prospect_name: presetName ?? "", phone_number: presetPhone ?? "", vehicle_type: "car",
      enquiry_id: presetEnquiryId ?? "", learner_id: presetLearnerId ?? "", status: "requested", learner_interest: "",
    },
  });

  const onSubmit = async (values: TrialValues) => {
    setServerError(null);
    try {
      const { learner_interest, ...rest } = values;
      const payload = cleanPayload({ ...rest });
      if (learner_interest === "yes") payload.learner_interest = true;
      if (learner_interest === "no") payload.learner_interest = false;
      const result = initial ? await trialService.update(initial.id, payload) : await trialService.create(payload);
      onSuccess(result);
    } catch (error) { setServerError(getApiError(error).detail); }
  };
  const onEnquiryChange = (id: string) => {
    const found = enquiries.data?.items.find((e) => e.id === id);
    if (found) { setValue("prospect_name", found.full_name); setValue("phone_number", found.phone_number); setValue("vehicle_type", found.preferred_vehicle_type); }
  };
  const onLearnerChange = (id: string) => {
    const found = learners.data?.items.find((l) => l.id === id);
    if (found) { setValue("prospect_name", found.full_name); setValue("phone_number", found.phone_number); setValue("vehicle_type", found.preferred_vehicle_type); }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverError ? <FormError message={serverError} /> : null}
      <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
        This records a <strong>requested / preferred</strong> trial time. It is not a confirmed slot against
        instructor or vehicle availability — staff confirm availability separately.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Linked enquiry (optional)" htmlFor="enquiry_id" error={errors.enquiry_id?.message}>
          <Select id="enquiry_id" {...register("enquiry_id")} onChange={(e) => { register("enquiry_id").onChange(e); onEnquiryChange(e.target.value); }}>
            <option value="">No linked enquiry</option>
            {(enquiries.data?.items ?? []).map((e) => <option key={e.id} value={e.id}>{e.enquiry_code} — {e.full_name}</option>)}
          </Select>
        </FormField>
        <FormField label="Linked learner (optional)" htmlFor="learner_id" error={errors.learner_id?.message}>
          <Select id="learner_id" {...register("learner_id")} onChange={(e) => { register("learner_id").onChange(e); onLearnerChange(e.target.value); }}>
            <option value="">No linked learner</option>
            {(learners.data?.items ?? []).map((l) => <option key={l.id} value={l.id}>{l.learner_code} — {l.full_name}</option>)}
          </Select>
        </FormField>
        <FormField label="Prospect name" htmlFor="prospect_name" required error={errors.prospect_name?.message}><Input id="prospect_name" {...register("prospect_name")} /></FormField>
        <FormField label="Phone number" htmlFor="phone_number" error={errors.phone_number?.message}><Input id="phone_number" type="tel" {...register("phone_number")} /></FormField>
        <FormField label="Vehicle preference" htmlFor="vehicle_type" required error={errors.vehicle_type?.message}>
          <Select id="vehicle_type" {...register("vehicle_type")}><option value="car">Car</option><option value="two_wheeler">Two-Wheeler</option></Select>
        </FormField>
        <FormField label="Status" htmlFor="status" error={errors.status?.message}>
          <Select id="status" {...register("status")}>
            <option value="requested">Requested</option><option value="scheduled">Scheduled (preferred time noted)</option>
            <option value="completed">Completed</option><option value="cancelled">Cancelled</option><option value="no_show">No Show</option>
          </Select>
        </FormField>
        <FormField label="Preferred date" htmlFor="preferred_date" error={errors.preferred_date?.message}><Input id="preferred_date" type="date" {...register("preferred_date")} /></FormField>
        <FormField label="Preferred time" htmlFor="preferred_time" error={errors.preferred_time?.message}><Input id="preferred_time" type="time" {...register("preferred_time")} /></FormField>
        <FormField label="Pickup location" htmlFor="pickup_location" error={errors.pickup_location?.message}><Input id="pickup_location" {...register("pickup_location")} /></FormField>
        <FormField label="Learner interest after trial" htmlFor="learner_interest" error={errors.learner_interest?.message}>
          <Select id="learner_interest" {...register("learner_interest")}>
            <option value="">Not recorded yet</option><option value="yes">Interested in enrolling</option><option value="no">Not interested</option>
          </Select>
        </FormField>
      </div>
      <FormField label="Staff notes" htmlFor="staff_notes" error={errors.staff_notes?.message}><Textarea id="staff_notes" rows={2} {...register("staff_notes")} /></FormField>
      <FormField label="Trial feedback" htmlFor="feedback" error={errors.feedback?.message}><Textarea id="feedback" rows={2} {...register("feedback")} placeholder="How did the trial go?" /></FormField>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting}>{initial ? "Save changes" : "Request trial"}</Button>
      </div>
    </form>
  );
}
