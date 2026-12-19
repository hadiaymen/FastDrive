"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { instructorService } from "@/services/scheduling";
import { instructorSchema, type InstructorValues } from "@/schemas/scheduling";
import type { Instructor } from "@/types/scheduling";
import { cleanPayload, getApiError, labelize } from "@/utils/format";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import { CheckboxField, FormError, FormField } from "@/components/forms/fields";

export function InstructorForm({ initial, showGender, onCancel, onSuccess }: {
  initial?: Instructor; showGender: boolean;
  onCancel: () => void; onSuccess: (instructor: Instructor) => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [vehicleTypes, setVehicleTypes] = useState<string[]>(initial?.vehicle_types ?? ["car"]);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<InstructorValues>({
    resolver: zodResolver(instructorSchema),
    defaultValues: initial ? {
      full_name: initial.full_name, contact_number: initial.contact_number ?? "",
      email: initial.email ?? "", gender: initial.gender ?? "",
      qualification: initial.qualification ?? "", user_id: initial.user_id ?? "",
      is_active: initial.is_active,
    } : { full_name: "", contact_number: "", email: "", gender: "", qualification: "", user_id: "", is_active: true },
  });
  const toggleType = (t: string, checked: boolean) =>
    setVehicleTypes((prev) => checked ? [...new Set([...prev, t])] : prev.filter((x) => x !== t));

  const onSubmit = async (values: InstructorValues) => {
    setServerError(null);
    if (vehicleTypes.length === 0) { setServerError("Select at least one vehicle type the instructor is qualified for."); return; }
    try {
      const payload = cleanPayload({ ...values, vehicle_types: vehicleTypes });
      if (!showGender) delete payload.gender;
      const saved = initial
        ? await instructorService.update(initial.id, payload)
        : await instructorService.create(payload);
      onSuccess(saved);
    } catch (error) { setServerError(getApiError(error).detail); }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverError ? <FormError message={serverError} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" htmlFor="instructor_name" required error={errors.full_name?.message}>
          <Input id="instructor_name" {...register("full_name")} /></FormField>
        <FormField label="Contact number" htmlFor="instructor_phone" error={errors.contact_number?.message}>
          <Input id="instructor_phone" {...register("contact_number")} placeholder="+91…" /></FormField>
        <FormField label="Email" htmlFor="instructor_email" error={errors.email?.message}>
          <Input id="instructor_email" type="email" {...register("email")} /></FormField>
        {showGender ? (
          <FormField label="Gender (staff only)" htmlFor="instructor_gender" error={errors.gender?.message}
            hint="Used for learner instructor preferences; not shown to learners.">
            <Select id="instructor_gender" {...register("gender")}>
              <option value="">Not recorded</option>
              {["female", "male", "other", "prefer_not_to_say"].map((g) => <option key={g} value={g}>{labelize(g)}</option>)}
            </Select></FormField>
        ) : null}
        <FormField label="Linked user ID" htmlFor="instructor_user_id" error={errors.user_id?.message}
          hint="Optional: UUID of the instructor login account.">
          <Input id="instructor_user_id" {...register("user_id")} /></FormField>
      </div>
      <FormField label="Qualification" htmlFor="instructor_qualification" error={errors.qualification?.message}>
        <Textarea id="instructor_qualification" rows={2} {...register("qualification")} placeholder="Licence categories, experience…" /></FormField>
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Qualified vehicle types *</legend>
        <div className="flex flex-wrap gap-4">
          <CheckboxField label="Car" htmlFor="instructor_type_car" checked={vehicleTypes.includes("car")}
            onChange={(e) => toggleType("car", e.target.checked)} />
          <CheckboxField label="Two-Wheeler" htmlFor="instructor_type_two" checked={vehicleTypes.includes("two_wheeler")}
            onChange={(e) => toggleType("two_wheeler", e.target.checked)} />
        </div>
      </fieldset>
      <CheckboxField label="Instructor is active" htmlFor="instructor_active" {...register("is_active")} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting}>{initial ? "Save instructor" : "Add instructor"}</Button>
      </div>
    </form>
  );
}
