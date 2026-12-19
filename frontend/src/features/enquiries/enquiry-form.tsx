
"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { enquirySchema, type EnquiryValues } from "@/schemas";
import { enquiryService } from "@/services";
import { useCourses } from "@/hooks/queries";
import { cleanPayload, formatPaise, getApiError } from "@/utils/format";
import type { Enquiry } from "@/types";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import { CheckboxField, DuplicateAlert, FormError, FormField } from "@/components/forms/fields";

const ENQUIRY_STATUSES = ["new","contacted","trial_requested","trial_scheduled","trial_completed","converted","not_interested"] as const;

export function EnquiryForm({ initial, onSuccess, onCancel }: {
  initial?: Enquiry; onSuccess: (e: Enquiry) => void; onCancel: () => void;
}) {
  const courses = useCourses();
  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ detail: string; existingId: string | null } | null>(null);
  const [forcing, setForcing] = useState(false);
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm<EnquiryValues>({
    resolver: zodResolver(enquirySchema),
    defaultValues: initial ? {
      full_name: initial.full_name, phone_number: initial.phone_number, source: initial.source,
      interested_course_id: initial.interested_course_id, preferred_vehicle_type: initial.preferred_vehicle_type,
      email: initial.email ?? "", date_of_birth: initial.date_of_birth ?? "", address: initial.address ?? "",
      pickup_location: initial.pickup_location ?? "", has_learner_licence: initial.has_learner_licence,
      preferred_contact_time: initial.preferred_contact_time ?? "",
      additional_requirements: initial.additional_requirements ?? "", status: initial.status,
    } : { source: "phone", preferred_vehicle_type: "car", has_learner_licence: false, interested_course_id: "", full_name: "", phone_number: "" },
  });

  const submit = async (values: EnquiryValues, force = false) => {
    setServerError(null);
    try {
      const payload = cleanPayload({ ...values });
      const result = initial
        ? await enquiryService.update(initial.id, payload)
        : await enquiryService.create(payload, force);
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
          existingHref={duplicate.existingId ? `/enquiries/${duplicate.existingId}` : undefined}
          existingLabel="View existing enquiry" onForce={forceCreate} forcing={forcing} />
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" htmlFor="full_name" required error={errors.full_name?.message}>
          <Input id="full_name" {...register("full_name")} placeholder="e.g. Anjali Menon" />
        </FormField>
        <FormField label="Phone number" htmlFor="phone_number" required error={errors.phone_number?.message}>
          <Input id="phone_number" type="tel" {...register("phone_number")} placeholder="98765 43210" />
        </FormField>
        <FormField label="Enquiry source" htmlFor="source" required error={errors.source?.message}>
          <Select id="source" {...register("source")}>
            <option value="phone">Phone</option><option value="walk_in">Walk-in</option>
            <option value="whatsapp">WhatsApp</option><option value="other">Other</option>
          </Select>
        </FormField>
        <FormField label="Interested course" htmlFor="interested_course_id" required error={errors.interested_course_id?.message}>
          <Select id="interested_course_id" {...register("interested_course_id")}>
            <option value="">{courses.isLoading ? "Loading courses…" : "Select a course"}</option>
            {(courses.data ?? []).filter((c) => c.is_active).map((c) => (
              <option key={c.id} value={c.id}>{c.name} — {c.price_display || formatPaise(c.price_paise)}</option>
            ))}
          </Select>
        </FormField>
        <FormField label="Preferred vehicle type" htmlFor="preferred_vehicle_type" required error={errors.preferred_vehicle_type?.message}>
          <Select id="preferred_vehicle_type" {...register("preferred_vehicle_type")}>
            <option value="car">Car</option><option value="two_wheeler">Two-Wheeler</option>
          </Select>
        </FormField>
        <FormField label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" {...register("email")} placeholder="name@example.com" />
        </FormField>
        <FormField label="Date of birth" htmlFor="date_of_birth" error={errors.date_of_birth?.message}>
          <Input id="date_of_birth" type="date" {...register("date_of_birth")} />
        </FormField>
        <FormField label="Preferred contact time" htmlFor="preferred_contact_time" error={errors.preferred_contact_time?.message}>
          <Input id="preferred_contact_time" {...register("preferred_contact_time")} placeholder="e.g. After 5 PM" />
        </FormField>
        <FormField label="Address" htmlFor="address" error={errors.address?.message}>
          <Textarea id="address" rows={2} {...register("address")} />
        </FormField>
        <FormField label="Preferred pickup location" htmlFor="pickup_location" error={errors.pickup_location?.message}>
          <Input id="pickup_location" {...register("pickup_location")} />
        </FormField>
      </div>
      <FormField label="Additional requirements" htmlFor="additional_requirements" error={errors.additional_requirements?.message}>
        <Textarea id="additional_requirements" rows={2} {...register("additional_requirements")} />
      </FormField>
      <div className="flex flex-wrap items-center gap-6">
        <CheckboxField label="Has existing learner's licence" htmlFor="has_learner_licence" {...register("has_learner_licence")} />
        {initial ? (
          <FormField label="Status" htmlFor="status" error={errors.status?.message}>
            <Select id="status" {...register("status")} className="w-auto">
              {ENQUIRY_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
            </Select>
          </FormField>
        ) : null}
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting}>{initial ? "Save changes" : "Add enquiry"}</Button>
      </div>
    </form>
  );
}
