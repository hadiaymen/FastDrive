
"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { learnerSchema, type LearnerValues } from "@/schemas";
import { learnerService } from "@/services";
import { cleanPayload, getApiError } from "@/utils/format";
import type { Learner } from "@/types";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import { CheckboxField, DuplicateAlert, FormError, FormField } from "@/components/forms/fields";

const LEARNER_STATUSES = ["registered","awaiting_documents","enrollment_pending","active","on_hold","completed","cancelled"] as const;

export function LearnerForm({ initial, onSuccess, onCancel }: {
  initial?: Learner; onSuccess: (l: Learner) => void; onCancel: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ detail: string; existingId: string | null } | null>(null);
  const [forcing, setForcing] = useState(false);
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm<LearnerValues>({
    resolver: zodResolver(learnerSchema),
    defaultValues: initial ? {
      full_name: initial.full_name, phone_number: initial.phone_number,
      date_of_birth: initial.date_of_birth ?? "", gender: initial.gender ?? "",
      email: initial.email ?? "", address: initial.address ?? "",
      emergency_contact_name: initial.emergency_contact_name ?? "",
      emergency_contact_phone: initial.emergency_contact_phone ?? "",
      preferred_vehicle_type: initial.preferred_vehicle_type,
      has_learner_licence: initial.has_learner_licence,
      learner_licence_number: initial.learner_licence_number ?? "",
      previous_experience: initial.previous_experience ?? "",
      pickup_location: initial.pickup_location ?? "",
      special_requirements: initial.special_requirements ?? "",
      registration_source: initial.registration_source ?? "", status: initial.status,
    } : { preferred_vehicle_type: "car", has_learner_licence: false, full_name: "", phone_number: "", gender: "" },
  });

  const submit = async (values: LearnerValues, force = false) => {
    setServerError(null);
    try {
      const payload = cleanPayload({ ...values });
      const result = initial ? await learnerService.update(initial.id, payload) : await learnerService.create(payload, force);
      onSuccess(result);
    } catch (error) {
      const info = getApiError(error);
      if (info.status === 409 && !initial) setDuplicate({ detail: info.detail, existingId: info.existingId });
      else setServerError(info.detail);
    }
  };
  const forceCreate = async () => { setForcing(true); try { await submit(getValues(), true); } finally { setForcing(false); } };

  return (
    <form onSubmit={handleSubmit((v) => submit(v))} noValidate className="space-y-4">
      {serverError ? <FormError message={serverError} /> : null}
      {duplicate ? (
        <DuplicateAlert detail={duplicate.detail}
          existingHref={duplicate.existingId ? `/learners/${duplicate.existingId}` : undefined}
          existingLabel="View existing learner" onForce={forceCreate} forcing={forcing} />
      ) : null}
      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-slate-800">Personal information</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Full name" htmlFor="full_name" required error={errors.full_name?.message}><Input id="full_name" {...register("full_name")} /></FormField>
          <FormField label="Phone number" htmlFor="phone_number" required error={errors.phone_number?.message}><Input id="phone_number" type="tel" {...register("phone_number")} placeholder="98765 43210" /></FormField>
          <FormField label="Date of birth" htmlFor="date_of_birth" error={errors.date_of_birth?.message}><Input id="date_of_birth" type="date" {...register("date_of_birth")} /></FormField>
          <FormField label="Gender (optional)" htmlFor="gender" error={errors.gender?.message}>
            <Select id="gender" {...register("gender")}>
              <option value="">Not provided</option><option value="female">Female</option>
              <option value="male">Male</option><option value="other">Other</option>
              <option value="prefer_not_to_say">Prefer not to say</option>
            </Select>
          </FormField>
          <FormField label="Email" htmlFor="email" error={errors.email?.message}><Input id="email" type="email" {...register("email")} /></FormField>
          <FormField label="Registration source" htmlFor="registration_source" error={errors.registration_source?.message}>
            <Input id="registration_source" {...register("registration_source")} placeholder="e.g. walk-in, phone, WhatsApp" />
          </FormField>
          <FormField label="Residential address" htmlFor="address" error={errors.address?.message}><Textarea id="address" rows={2} {...register("address")} /></FormField>
          <div className="space-y-4">
            <FormField label="Emergency contact name" htmlFor="emergency_contact_name" error={errors.emergency_contact_name?.message}><Input id="emergency_contact_name" {...register("emergency_contact_name")} /></FormField>
            <FormField label="Emergency contact number" htmlFor="emergency_contact_phone" error={errors.emergency_contact_phone?.message}><Input id="emergency_contact_phone" type="tel" {...register("emergency_contact_phone")} /></FormField>
          </div>
        </div>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-slate-800">Driving information</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Preferred vehicle" htmlFor="preferred_vehicle_type" required error={errors.preferred_vehicle_type?.message}>
            <Select id="preferred_vehicle_type" {...register("preferred_vehicle_type")}><option value="car">Car</option><option value="two_wheeler">Two-Wheeler</option></Select>
          </FormField>
          <FormField label="Learner's licence number" htmlFor="learner_licence_number" error={errors.learner_licence_number?.message}><Input id="learner_licence_number" {...register("learner_licence_number")} /></FormField>
          <FormField label="Previous driving experience" htmlFor="previous_experience" error={errors.previous_experience?.message}><Input id="previous_experience" {...register("previous_experience")} placeholder="e.g. None, some scooter riding" /></FormField>
          <FormField label="Preferred pickup location" htmlFor="pickup_location" error={errors.pickup_location?.message}><Input id="pickup_location" {...register("pickup_location")} /></FormField>
          <FormField label="Special requirements" htmlFor="special_requirements" error={errors.special_requirements?.message}><Textarea id="special_requirements" rows={2} {...register("special_requirements")} /></FormField>
          {initial ? (
            <FormField label="Status" htmlFor="status" error={errors.status?.message}>
              <Select id="status" {...register("status")}>{LEARNER_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}</Select>
            </FormField>
          ) : null}
        </div>
        <CheckboxField label="Has existing learner's licence" htmlFor="has_learner_licence" {...register("has_learner_licence")} />
      </fieldset>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting}>{initial ? "Save changes" : "Add learner"}</Button>
      </div>
    </form>
  );
}
