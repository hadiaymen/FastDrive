
"use client";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { enrollmentSchema, type EnrollmentValues } from "@/schemas";
import { enrollmentService } from "@/services";
import { useCourses, useLearnerOptions } from "@/hooks/queries";
import { useDebounced } from "@/hooks/useDebounced";
import { formatPaise, getApiError, rupeesToPaise } from "@/utils/format";
import type { Enrollment } from "@/types";
import { Button, Input, Select } from "@/components/ui/primitives";
import { DuplicateAlert, FormError, FormField } from "@/components/forms/fields";

export function calculateFinalFeePaise(pricePaise: number, discountRupees: number): number {
  return Math.max(0, pricePaise - rupeesToPaise(discountRupees || 0));
}

export function EnrollmentForm({ presetLearnerId, onSuccess, onCancel }: {
  presetLearnerId?: string; onSuccess: (e: Enrollment) => void; onCancel: () => void;
}) {
  const courses = useCourses();
  const [learnerSearch, setLearnerSearch] = useState("");
  const debouncedSearch = useDebounced(learnerSearch);
  const learners = useLearnerOptions(debouncedSearch);
  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ detail: string; existingId: string | null } | null>(null);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<EnrollmentValues>({
    resolver: zodResolver(enrollmentSchema),
    defaultValues: { learner_id: presetLearnerId ?? "", course_id: "", discount_rupees: 0, payment_status: "unpaid", status: "draft" },
  });
  const courseId = watch("course_id");
  const discount = Number(watch("discount_rupees")) || 0;
  const course = useMemo(() => (courses.data ?? []).find((c) => c.id === courseId), [courses.data, courseId]);
  const discountTooBig = course ? rupeesToPaise(discount) > course.price_paise : false;

  const onSubmit = async (values: EnrollmentValues) => {
    setServerError(null); setDuplicate(null);
    if (discountTooBig) { setServerError("Discount cannot exceed the course price."); return; }
    try {
      const result = await enrollmentService.create({
        learner_id: values.learner_id, course_id: values.course_id,
        discount_paise: rupeesToPaise(values.discount_rupees || 0),
        payment_status: values.payment_status, status: values.status,
      });
      onSuccess(result);
    } catch (error) {
      const info = getApiError(error);
      if (info.status === 409) setDuplicate({ detail: info.detail, existingId: info.existingId });
      else setServerError(info.detail);
    }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverError ? <FormError message={serverError} /> : null}
      {duplicate ? (
        <DuplicateAlert detail={duplicate.detail}
          existingHref={duplicate.existingId ? `/enrollments/${duplicate.existingId}` : undefined}
          existingLabel="View existing enrollment" />
      ) : null}
      {!presetLearnerId ? (
        <FormField label="Search learner" htmlFor="learner_search" hint="Search by name, phone or learner ID, then select below.">
          <Input id="learner_search" value={learnerSearch} onChange={(e) => setLearnerSearch(e.target.value)} placeholder="Search learners…" />
        </FormField>
      ) : null}
      <FormField label="Learner" htmlFor="learner_id" required error={errors.learner_id?.message}>
        <Select id="learner_id" {...register("learner_id")} disabled={Boolean(presetLearnerId) && learners.isLoading}>
          <option value="">{learners.isLoading ? "Loading learners…" : "Select a learner"}</option>
          {(learners.data?.items ?? []).map((l) => <option key={l.id} value={l.id}>{l.learner_code} — {l.full_name} ({l.phone_number})</option>)}
          {presetLearnerId && !(learners.data?.items ?? []).some((l) => l.id === presetLearnerId)
            ? <option value={presetLearnerId}>Selected learner</option> : null}
        </Select>
      </FormField>
      <FormField label="Course" htmlFor="course_id" required error={errors.course_id?.message}>
        <Select id="course_id" {...register("course_id")}>
          <option value="">{courses.isLoading ? "Loading courses…" : "Select a course"}</option>
          {(courses.data ?? []).filter((c) => c.is_active).map((c) => (
            <option key={c.id} value={c.id}>{c.name} — {c.price_display || formatPaise(c.price_paise)}</option>
          ))}
        </Select>
      </FormField>
      {course ? (
        <div className="rounded-lg bg-slate-50 p-4 text-sm" aria-label="Fee breakdown">
          <p className="mb-2 font-medium text-slate-800">{course.name}{course.lessons_count ? ` · ${course.lessons_count} lessons` : ""}{course.lesson_duration_minutes ? ` · ${course.lesson_duration_minutes} min each` : ""} · Min. age {course.min_age_years}</p>
          <dl className="space-y-1">
            <div className="flex justify-between"><dt className="text-slate-500">Course price</dt><dd>{formatPaise(course.price_paise)}{course.billing_note ? ` ${course.billing_note}` : ""}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Discount</dt><dd>− {formatPaise(rupeesToPaise(discount))}</dd></div>
            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold"><dt>Final fee</dt><dd>{formatPaise(calculateFinalFeePaise(course.price_paise, discount))}</dd></div>
          </dl>
          {discountTooBig ? <p role="alert" className="mt-2 text-xs text-red-600">Discount cannot exceed the course price.</p> : null}
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Discount (₹)" htmlFor="discount_rupees" error={errors.discount_rupees?.message}>
          <Input id="discount_rupees" type="number" min="0" step="1" {...register("discount_rupees")} />
        </FormField>
        <FormField label="Payment status" htmlFor="payment_status" error={errors.payment_status?.message}>
          <Select id="payment_status" {...register("payment_status")}>
            <option value="unpaid">Unpaid</option><option value="partially_paid">Partially Paid</option><option value="paid">Paid</option>
          </Select>
        </FormField>
        <FormField label="Enrollment status" htmlFor="status" error={errors.status?.message}>
          <Select id="status" {...register("status")}>
            <option value="draft">Draft</option><option value="pending_documents">Pending Documents</option>
            <option value="pending_signature">Pending Signature</option><option value="confirmed">Confirmed</option>
          </Select>
        </FormField>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting} disabled={discountTooBig}>Create enrollment</Button>
      </div>
    </form>
  );
}
