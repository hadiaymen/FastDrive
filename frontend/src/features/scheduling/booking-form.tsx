"use client";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { learnerService } from "@/services";
import { availabilityService, bookingService, learnerSchedulingService } from "@/services/scheduling";
import { useCourses, useLearnerOptions } from "@/hooks/queries";
import { useDebounced } from "@/hooks/useDebounced";
import { bookingSchema, type BookingValues } from "@/schemas/scheduling";
import type { Booking } from "@/types/scheduling";
import { formatKolkata, isoToKolkataLocal, kolkataLocalToISO, nowKolkataLocal } from "@/utils/scheduling";
import { formatPaise, getApiError, labelize, rupeesToPaise } from "@/utils/format";
import { Button, Input, Select, Skeleton, Textarea } from "@/components/ui/primitives";
import { CheckboxField, FormError, FormField } from "@/components/forms/fields";

export interface BookingFormInitial {
  learnerId?: string; learnerName?: string; startLocal?: string;
  instructorId?: string; vehicleId?: string;
}

export function BookingForm({ initial, onCancel, onSuccess }: {
  initial?: BookingFormInitial; onCancel: () => void; onSuccess: (booking: Booking) => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [learnerSearch, setLearnerSearch] = useState("");
  const debouncedSearch = useDebounced(learnerSearch);
  const learnerOptions = useLearnerOptions(debouncedSearch);
  const courses = useCourses();

  const form = useForm<BookingValues>({
    resolver: zodResolver(bookingSchema),
    defaultValues: {
      learner_id: initial?.learnerId ?? "", enrollment_id: "",
      start_local: initial?.startLocal ?? nowKolkataLocal(120),
      instructor_id: initial?.instructorId ?? "", vehicle_id: initial?.vehicleId ?? "",
      pickup_location: "", special_instructions: "", lesson_type: "included",
      status: "scheduled", extra_price_rupees: "", payment_reference: "",
      preference_override: false, preference_override_reason: "",
    },
  });
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = form;
  const learnerId = watch("learner_id");
  const enrollmentId = watch("enrollment_id");
  const startLocal = watch("start_local");
  const instructorId = watch("instructor_id");
  const vehicleId = watch("vehicle_id");
  const lessonType = watch("lesson_type");
  const debouncedStart = useDebounced(startLocal, 400);

  const learnerDetail = useQuery({
    queryKey: ["learner", learnerId], enabled: Boolean(learnerId),
    queryFn: () => learnerService.get(learnerId),
  });
  const enrollments = useMemo(
    () => (learnerDetail.data?.enrollments ?? []).filter((e) => e.status === "confirmed"),
    [learnerDetail.data]);
  const enrollment = enrollments.find((e) => e.id === enrollmentId) ?? (enrollments.length === 1 ? enrollments[0] : undefined);
  const course = (courses.data ?? []).find((c) => c.id === enrollment?.course_id);
  const balanceQuery = useQuery({
    queryKey: ["learner-balance", learnerId], enabled: Boolean(learnerId),
    queryFn: () => learnerSchedulingService.balance(learnerId),
  });
  const balance = (balanceQuery.data ?? []).find((b) => !enrollment || b.enrollment_id === enrollment.id)
    ?? balanceQuery.data?.[0];
  const preferencesQuery = useQuery({
    queryKey: ["learner-preferences", learnerId], enabled: Boolean(learnerId),
    queryFn: () => learnerSchedulingService.preferences(learnerId),
    retry: false,
  });
  const preferredGender = preferencesQuery.data?.preferred_instructor_gender ?? null;

  useEffect(() => {
    if (enrollments.length === 1 && !enrollmentId) setValue("enrollment_id", enrollments[0].id);
  }, [enrollments, enrollmentId, setValue]);
  useEffect(() => {
    const pickup = preferencesQuery.data?.pickup_location ?? learnerDetail.data?.pickup_location;
    if (pickup && !form.getValues("pickup_location")) setValue("pickup_location", pickup);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferencesQuery.data, learnerDetail.data]);
  useEffect(() => {
    if (lessonType === "extra" && course?.extra_lesson_price_paise != null && !form.getValues("extra_price_rupees")) {
      setValue("extra_price_rupees", String(course.extra_lesson_price_paise / 100));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonType, course?.extra_lesson_price_paise]);

  const availability = useQuery({
    queryKey: ["availability", debouncedStart, learnerId, enrollment?.id, course?.id],
    enabled: Boolean(debouncedStart && learnerId),
    queryFn: () => availabilityService.check({
      start_datetime: kolkataLocalToISO(debouncedStart),
      learner_id: learnerId || undefined,
      enrollment_id: enrollment?.id,
      course_id: course?.id,
      preferred_instructor_gender: preferredGender ?? undefined,
    }),
    retry: false,
  });
  const avail = availability.data;
  const selectedInstructor = avail?.instructors.find((i) => i.instructor.id === instructorId);
  const preferenceMismatch = Boolean(
    (avail?.preference_warning) ||
    (preferredGender === "female" && selectedInstructor && selectedInstructor.instructor.gender
      && selectedInstructor.instructor.gender !== "female"));
  const remaining = balance?.remaining_lessons;
  const includedExhausted = remaining !== null && remaining !== undefined && remaining <= 0;

  const onSubmit = async (values: BookingValues) => {
    setServerError(null);
    if (preferenceMismatch && !values.preference_override) {
      setServerError("This slot does not match the learner's instructor preference. Pick an alternative slot, or tick the override and give a reason.");
      return;
    }
    try {
      // Revalidate availability immediately before submitting.
      const fresh = await availability.refetch();
      const freshData = fresh.data ?? avail;
      if (freshData) {
        const ins = freshData.instructors.find((i) => i.instructor.id === values.instructor_id);
        const veh = freshData.vehicles.find((v) => v.vehicle.id === values.vehicle_id);
        if (ins && !ins.available) {
          setServerError(`Instructor is no longer available: ${ins.reasons.join("; ") || "conflict"}. Please choose another instructor or time.`);
          return;
        }
        if (veh && !veh.available) {
          setServerError(`Vehicle is no longer available: ${veh.reasons.join("; ") || "conflict"}. Please choose another vehicle or time.`);
          return;
        }
      }
      const booking = await bookingService.create({
        learner_id: values.learner_id,
        enrollment_id: values.enrollment_id || enrollment?.id || undefined,
        instructor_id: values.instructor_id,
        vehicle_id: values.vehicle_id,
        start_datetime: kolkataLocalToISO(values.start_local),
        pickup_location: values.pickup_location?.trim() || undefined,
        special_instructions: values.special_instructions?.trim() || undefined,
        lesson_type: values.lesson_type,
        allow_extra: values.lesson_type === "extra",
        extra_lesson_price_paise: values.lesson_type === "extra" && values.extra_price_rupees
          ? rupeesToPaise(Number(values.extra_price_rupees)) : undefined,
        payment_reference: values.payment_reference?.trim() || undefined,
        status: values.status,
        ...(values.preference_override ? {
          override_preference: true,
          override_reason: values.preference_override_reason?.trim(),
        } : {}),
      });
      onSuccess(booking);
    } catch (error) {
      const info = getApiError(error);
      setServerError(info.status === 409 ? `Booking conflict: ${info.detail}` : info.detail);
    }
  };

  const learnerChoices = learnerOptions.data?.items ?? [];
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverError ? <FormError message={serverError} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Search learner" htmlFor="booking_learner_search" hint="Type a name, code or phone number">
          <Input id="booking_learner_search" value={learnerSearch} onChange={(e) => setLearnerSearch(e.target.value)} placeholder="Search learners…" />
        </FormField>
        <FormField label="Learner" htmlFor="booking_learner" required error={errors.learner_id?.message}>
          <Select id="booking_learner" {...register("learner_id")}>
            <option value="">Select learner</option>
            {initial?.learnerId && !learnerChoices.some((l) => l.id === initial.learnerId)
              ? <option value={initial.learnerId}>{initial.learnerName ?? "Selected learner"}</option> : null}
            {learnerChoices.map((l) => <option key={l.id} value={l.id}>{l.full_name} ({l.learner_code})</option>)}
          </Select>
        </FormField>
      </div>
      {learnerId ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Enrollment / course" htmlFor="booking_enrollment" error={errors.enrollment_id?.message}
            hint={enrollments.length === 0 && !learnerDetail.isLoading ? "No confirmed enrollment — booking may fail until enrollment is confirmed." : undefined}>
            <Select id="booking_enrollment" {...register("enrollment_id")}>
              <option value="">{enrollments.length > 1 ? "Select enrollment" : "Auto (confirmed enrollment)"}</option>
              {enrollments.map((e) => <option key={e.id} value={e.id}>{e.enrollment_code} · {e.course?.name ?? "Course"}</option>)}
            </Select>
          </FormField>
          <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700" aria-label="Course and lesson balance">
            {learnerDetail.isLoading || balanceQuery.isLoading ? <Skeleton className="h-10 w-full" /> : (
              <>
                <p><span className="font-medium">{course?.name ?? enrollment?.course?.name ?? "Course"}</span>
                  {course?.lesson_duration_minutes ? ` · ${course.lesson_duration_minutes} min lesson` : ""}
                  {course?.vehicle_type ? ` · ${labelize(course.vehicle_type)}` : ""}</p>
                {balance ? (
                  <p className="mt-1 text-slate-500">
                    Balance: {balance.remaining_lessons === null ? "pay-per-lesson" : `${balance.remaining_lessons} remaining`}
                    {" · "}{balance.completed_lessons} completed · {balance.upcoming_lessons} upcoming
                    {balance.total_lessons !== null ? ` of ${balance.total_lessons}` : ""}
                  </p>
                ) : <p className="mt-1 text-slate-500">Lesson balance unavailable.</p>}
                {includedExhausted ? (
                  <p className="mt-1 flex items-start gap-1 text-amber-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    Included lessons are exhausted — book this as an extra lesson.</p>
                ) : null}
              </>
            )}
          </div>
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Date and time (Asia/Kolkata)" htmlFor="booking_start" required error={errors.start_local?.message}>
          <Input id="booking_start" type="datetime-local" {...register("start_local")} />
        </FormField>
        <FormField label="Booking status" htmlFor="booking_status" error={errors.status?.message}>
          <Select id="booking_status" {...register("status")}>
            <option value="scheduled">Scheduled (pending confirmation)</option>
            <option value="confirmed">Confirmed</option>
          </Select>
        </FormField>
      </div>

      <fieldset className="rounded-lg border border-slate-200 p-3">
        <legend className="px-1 text-sm font-medium text-slate-700">Availability at selected time</legend>
        {!learnerId ? <p className="text-sm text-slate-500">Select a learner to check instructor and vehicle availability.</p>
          : availability.isLoading || availability.isFetching && !avail ? <Skeleton className="h-24 w-full" />
          : availability.isError ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-red-700">
              <span>{getApiError(availability.error).detail}</span>
              <Button type="button" variant="secondary" onClick={() => availability.refetch()}><RefreshCw className="h-4 w-4" /> Retry availability</Button>
            </div>
          ) : avail ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                {formatKolkata(avail.start_datetime)} – {formatKolkata(avail.end_datetime)} IST
                {avail.lesson_duration_minutes ? ` · ${avail.lesson_duration_minutes} minutes` : ""}
                <button type="button" className="ml-2 font-medium text-amber-700 hover:underline" onClick={() => availability.refetch()}>Re-check</button>
              </p>
              {avail.preference_warning ? (
                <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <p className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{avail.preference_warning}</span></p>
                  {avail.alternative_slots.length > 0 ? (
                    <div className="mt-2">
                      <p className="font-medium">Alternative slots matching the preference:</p>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {avail.alternative_slots.slice(0, 6).map((slot) => (
                          <Button key={slot.start_datetime} type="button" variant="secondary" className="px-2 py-1 text-xs"
                            onClick={() => { setValue("start_local", isoToKolkataLocal(slot.start_datetime)); setValue("preference_override", false); }}>
                            {formatKolkata(slot.start_datetime)}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="mb-2 text-sm font-medium text-slate-700">Instructor *</p>
                  {errors.instructor_id ? <p role="alert" className="mb-1 text-xs text-red-600">{errors.instructor_id.message}</p> : null}
                  <ul className="max-h-56 space-y-1 overflow-y-auto" aria-label="Instructors">
                    {avail.instructors.map(({ instructor, available, reasons }) => (
                      <li key={instructor.id}>
                        <label className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${available ? "cursor-pointer border-slate-200 hover:border-amber-400" : "border-slate-100 bg-slate-50 text-slate-400"} ${instructorId === instructor.id ? "border-amber-500 bg-amber-50" : ""}`}>
                          <input type="radio" name="booking_instructor" value={instructor.id} disabled={!available}
                            checked={instructorId === instructor.id} onChange={() => setValue("instructor_id", instructor.id, { shouldValidate: true })}
                            className="mt-1 accent-amber-500" aria-label={`Instructor ${instructor.full_name}`} />
                          <span className="flex-1">
                            <span className="font-medium text-slate-800">{instructor.full_name}</span>
                            <span className="block text-xs">{instructor.instructor_code} · {instructor.vehicle_types.map(labelize).join(", ") || "—"}</span>
                            {available
                              ? <span className="flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Available</span>
                              : <span className="flex items-start gap-1 text-xs text-red-600"><XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {reasons.join("; ") || "Unavailable"}</span>}
                          </span>
                        </label>
                      </li>
                    ))}
                    {avail.instructors.length === 0 ? <li className="text-sm text-slate-500">No instructors found.</li> : null}
                  </ul>
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium text-slate-700">Vehicle *</p>
                  {errors.vehicle_id ? <p role="alert" className="mb-1 text-xs text-red-600">{errors.vehicle_id.message}</p> : null}
                  <ul className="max-h-56 space-y-1 overflow-y-auto" aria-label="Vehicles">
                    {avail.vehicles.map(({ vehicle, available, reasons }) => (
                      <li key={vehicle.id}>
                        <label className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${available ? "cursor-pointer border-slate-200 hover:border-amber-400" : "border-slate-100 bg-slate-50 text-slate-400"} ${vehicleId === vehicle.id ? "border-amber-500 bg-amber-50" : ""}`}>
                          <input type="radio" name="booking_vehicle" value={vehicle.id} disabled={!available}
                            checked={vehicleId === vehicle.id} onChange={() => setValue("vehicle_id", vehicle.id, { shouldValidate: true })}
                            className="mt-1 accent-amber-500" aria-label={`Vehicle ${vehicle.registration_number}`} />
                          <span className="flex-1">
                            <span className="font-medium text-slate-800">{vehicle.registration_number}</span>
                            <span className="block text-xs">{labelize(vehicle.vehicle_type)}{vehicle.model ? ` · ${vehicle.model}` : ""} · {labelize(vehicle.status)}</span>
                            {available
                              ? <span className="flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Available</span>
                              : <span className="flex items-start gap-1 text-xs text-red-600"><XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {reasons.join("; ") || "Unavailable"}</span>}
                          </span>
                        </label>
                      </li>
                    ))}
                    {avail.vehicles.length === 0 ? <li className="text-sm text-slate-500">No vehicles found.</li> : null}
                  </ul>
                </div>
              </div>
              {preferenceMismatch ? (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                  <CheckboxField label="Override instructor preference for this booking" htmlFor="booking_override" {...register("preference_override")} />
                  <div className="mt-2">
                    <FormField label="Override reason" htmlFor="booking_override_reason" required error={errors.preference_override_reason?.message}>
                      <Input id="booking_override_reason" {...register("preference_override_reason")} placeholder="e.g. Learner agreed on call" />
                    </FormField>
                  </div>
                </div>
              ) : null}
            </div>
          ) : <p className="text-sm text-slate-500">Choose a date and time to check availability.</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Lesson type" htmlFor="booking_lesson_type" error={errors.lesson_type?.message}>
          <Select id="booking_lesson_type" {...register("lesson_type")}>
            <option value="included">Included in course</option>
            <option value="extra">Extra lesson (paid)</option>
          </Select>
        </FormField>
        {lessonType === "extra" ? (
          <FormField label="Extra lesson price (₹)" htmlFor="booking_extra_price" error={errors.extra_price_rupees?.message}
            hint={course?.extra_lesson_price_paise != null ? `Course extra price: ${formatPaise(course.extra_lesson_price_paise)}` : "Leave blank to use the course extra-lesson price"}>
            <Input id="booking_extra_price" type="number" min="0" step="1" {...register("extra_price_rupees")} />
          </FormField>
        ) : <div />}
        <FormField label="Pickup location" htmlFor="booking_pickup" error={errors.pickup_location?.message}>
          <Input id="booking_pickup" {...register("pickup_location")} placeholder="Pickup point" />
        </FormField>
        <FormField label="Payment reference" htmlFor="booking_payment_ref" error={errors.payment_reference?.message}
          hint="UPI / bank reference for extra lessons">
          <Input id="booking_payment_ref" {...register("payment_reference")} />
        </FormField>
      </div>
      <FormField label="Special instructions" htmlFor="booking_instructions" error={errors.special_instructions?.message}>
        <Textarea id="booking_instructions" rows={2} {...register("special_instructions")} />
      </FormField>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting}>Create booking</Button>
      </div>
    </form>
  );
}
