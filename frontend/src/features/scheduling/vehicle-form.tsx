"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { vehicleService } from "@/services/scheduling";
import { useInstructors } from "@/hooks/scheduling";
import { vehicleSchema, type VehicleValues } from "@/schemas/scheduling";
import type { Vehicle } from "@/types/scheduling";
import { cleanPayload, getApiError, labelize } from "@/utils/format";
import { isPlaceholderVehicle } from "@/utils/scheduling";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import { FormError, FormField } from "@/components/forms/fields";

export const MANUAL_VEHICLE_STATUSES = ["available", "under_maintenance", "out_of_service", "inactive"] as const;

export function PlaceholderBadge({ vehicle }: { vehicle: Vehicle }) {
  if (!isPlaceholderVehicle(vehicle)) return null;
  return <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Placeholder / sample</span>;
}

export function VehicleForm({ initial, onCancel, onSuccess }: {
  initial?: Vehicle; onCancel: () => void; onSuccess: (vehicle: Vehicle) => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const instructors = useInstructors({ page: 1, page_size: 100 });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<VehicleValues>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: initial ? {
      registration_number: initial.registration_number, vehicle_type: initial.vehicle_type,
      model: initial.model ?? "", transmission_type: initial.transmission_type ?? "",
      assigned_instructor_id: initial.assigned_instructor_id ?? "",
      availability_status: (MANUAL_VEHICLE_STATUSES as readonly string[]).includes(initial.operational_status)
        ? initial.operational_status as VehicleValues["availability_status"] : "available",
      notes: initial.notes ?? "",
    } : { registration_number: "", vehicle_type: "car", model: "", transmission_type: "", assigned_instructor_id: "", availability_status: "available", notes: "" },
  });
  const onSubmit = async (values: VehicleValues) => {
    setServerError(null);
    try {
      const payload = cleanPayload({ ...values, assigned_instructor_id: values.assigned_instructor_id || null });
      const saved = initial ? await vehicleService.update(initial.id, payload) : await vehicleService.create(payload);
      onSuccess(saved);
    } catch (error) { setServerError(getApiError(error).detail); }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverError ? <FormError message={serverError} /> : null}
      {initial && isPlaceholderVehicle(initial) ? (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          This is a placeholder / sample vehicle. Replace its registration and details with a real vehicle before relying on it.
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Registration number" htmlFor="vehicle_reg" required error={errors.registration_number?.message}>
          <Input id="vehicle_reg" {...register("registration_number")} placeholder="KL 39 …" /></FormField>
        <FormField label="Vehicle type" htmlFor="vehicle_type" required error={errors.vehicle_type?.message}>
          <Select id="vehicle_type" {...register("vehicle_type")}>
            <option value="car">Car</option><option value="two_wheeler">Two-Wheeler</option>
          </Select></FormField>
        <FormField label="Model" htmlFor="vehicle_model" error={errors.model?.message}>
          <Input id="vehicle_model" {...register("model")} placeholder="e.g. Maruti Swift" /></FormField>
        <FormField label="Transmission" htmlFor="vehicle_transmission" error={errors.transmission_type?.message}>
          <Select id="vehicle_transmission" {...register("transmission_type")}>
            <option value="">Not specified</option><option value="manual">Manual</option><option value="automatic">Automatic</option>
          </Select></FormField>
        <FormField label="Assigned instructor" htmlFor="vehicle_instructor" error={errors.assigned_instructor_id?.message}>
          <Select id="vehicle_instructor" {...register("assigned_instructor_id")}>
            <option value="">Unassigned</option>
            {(instructors.data?.items ?? []).map((i) => <option key={i.id} value={i.id}>{i.full_name}</option>)}
          </Select></FormField>
        <FormField label="Operational status" htmlFor="vehicle_status" error={errors.availability_status?.message}
          hint="“Booked” is derived from bookings and cannot be set manually.">
          <Select id="vehicle_status" {...register("availability_status")}>
            {MANUAL_VEHICLE_STATUSES.map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
          </Select></FormField>
      </div>
      <FormField label="Notes" htmlFor="vehicle_notes" error={errors.notes?.message}>
        <Textarea id="vehicle_notes" rows={2} {...register("notes")} /></FormField>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting}>{initial ? "Save vehicle" : "Add vehicle"}</Button>
      </div>
    </form>
  );
}
