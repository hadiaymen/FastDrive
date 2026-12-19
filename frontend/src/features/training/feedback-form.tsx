"use client";
import { useState } from "react";
import { trainingService } from "@/services/training";
import { toast } from "@/stores/toast";
import { formatDateTime, getApiError, labelize } from "@/utils/format";
import { Button, DetailRow, Input, Select, Textarea } from "@/components/ui/primitives";
import { FormError, FormField } from "@/components/forms/fields";
import {
  FEEDBACK_RECOMMENDATIONS, LESSON_OUTCOMES,
  type FeedbackPayload, type LessonFeedback, type LessonHistoryItem, type ReportStatus,
} from "@/types/training";
import { useInvalidateTraining } from "./shared";

interface FeedbackValues {
  lesson_objective: string; skills_practised: string; strengths: string;
  improvement_areas: string; observed_difficulties: string;
  instructor_comments: string; instructor_private_notes: string;
  next_steps: string; lesson_outcome: string; recommendation: string;
}

const REQUIRED_FOR_SUBMIT: Array<{ key: keyof FeedbackValues; label: string }> = [
  { key: "lesson_outcome", label: "Lesson outcome" },
  { key: "recommendation", label: "Recommendation" },
  { key: "strengths", label: "Strengths" },
  { key: "improvement_areas", label: "Areas to improve" },
  { key: "instructor_comments", label: "Instructor comments" },
];

export function FeedbackForm({ bookingId, lesson, existing, onDone, onCancel }: {
  bookingId: string; lesson: LessonHistoryItem; existing: LessonFeedback | null;
  onDone?: (feedback: LessonFeedback) => void; onCancel?: () => void;
}) {
  const invalidate = useInvalidateTraining();
  const [values, setValues] = useState<FeedbackValues>({
    lesson_objective: existing?.lesson_objective ?? "",
    skills_practised: existing?.skills_practised?.join(", ") ?? "",
    strengths: existing?.strengths ?? "",
    improvement_areas: existing?.improvement_areas ?? "",
    observed_difficulties: existing?.observed_difficulties ?? "",
    instructor_comments: existing?.instructor_comments ?? "",
    instructor_private_notes: existing?.instructor_private_notes ?? "",
    next_steps: existing?.next_steps ?? "",
    lesson_outcome: existing?.lesson_outcome ?? "",
    recommendation: existing?.recommendation ?? "",
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FeedbackValues, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<ReportStatus | null>(null);
  const set = (key: keyof FeedbackValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  const save = async (reportStatus: ReportStatus) => {
    setError(null);
    if (reportStatus === "submitted") {
      const errors: Partial<Record<keyof FeedbackValues, string>> = {};
      for (const { key, label } of REQUIRED_FOR_SUBMIT) {
        if (!values[key].trim()) errors[key] = `${label} is required to submit the report.`;
      }
      setFieldErrors(errors);
      if (Object.keys(errors).length > 0) {
        setError("Complete the required fields before submitting, or save as a draft.");
        return;
      }
    } else {
      setFieldErrors({});
    }
    const payload: FeedbackPayload = {
      lesson_objective: values.lesson_objective.trim() || null,
      skills_practised: values.skills_practised.split(",").map((s) => s.trim()).filter(Boolean),
      strengths: values.strengths.trim() || null,
      improvement_areas: values.improvement_areas.trim() || null,
      observed_difficulties: values.observed_difficulties.trim() || null,
      instructor_comments: values.instructor_comments.trim() || null,
      instructor_private_notes: values.instructor_private_notes.trim() || null,
      next_steps: values.next_steps.trim() || null,
      lesson_outcome: (values.lesson_outcome || null) as FeedbackPayload["lesson_outcome"],
      recommendation: (values.recommendation || null) as FeedbackPayload["recommendation"],
      report_status: reportStatus,
    };
    setSaving(reportStatus);
    try {
      const result = existing
        ? await trainingService.updateFeedback(existing.id, payload)
        : await trainingService.createFeedback(bookingId, payload);
      toast.success(reportStatus === "submitted"
        ? (existing?.report_status === "submitted" ? "Report correction saved." : "Lesson report submitted.")
        : "Draft saved.");
      invalidate();
      onDone?.(result);
    } catch (err) {
      const info = getApiError(err);
      setError(info.status === 409
        ? "A report already exists for this lesson. Reload the lesson to edit it."
        : info.detail);
    } finally { setSaving(null); }
  };

  const isSubmitted = existing?.report_status === "submitted";
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save("submitted"); }} noValidate className="space-y-5">
      {error ? <FormError message={error} /> : null}
      <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 px-4 py-1">
        <DetailRow label="Lesson" value={`${lesson.booking_code} · ${formatDateTime(lesson.start_datetime)}`} />
        <DetailRow label="Learner" value={lesson.learner_name} />
        <DetailRow label="Instructor" value={lesson.instructor_name} />
        <DetailRow label="Course" value={lesson.course_name} />
        <DetailRow label="Vehicle" value={lesson.vehicle_registration} />
        <DetailRow label="Duration" value={`${lesson.lesson_duration_minutes} minutes · ${labelize(lesson.lesson_type)}`} />
      </dl>
      {isSubmitted ? (
        <p className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900">
          This report is already submitted. Saving changes records a correction and keeps the original in the audit history.
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Lesson objective" htmlFor="lesson_objective">
          <Input id="lesson_objective" value={values.lesson_objective} onChange={set("lesson_objective")}
            placeholder="e.g. Junction handling and mirror checks" />
        </FormField>
        <FormField label="Skills practised" htmlFor="skills_practised" hint="Separate skills with commas.">
          <Input id="skills_practised" value={values.skills_practised} onChange={set("skills_practised")}
            placeholder="e.g. Clutch control, Reverse parking" />
        </FormField>
        <FormField label="Lesson outcome" htmlFor="lesson_outcome" required error={fieldErrors.lesson_outcome}>
          <Select id="lesson_outcome" value={values.lesson_outcome} onChange={set("lesson_outcome")}>
            <option value="">Select outcome</option>
            {LESSON_OUTCOMES.map((o) => <option key={o} value={o}>{labelize(o)}</option>)}
          </Select>
        </FormField>
        <FormField label="Recommendation" htmlFor="recommendation" required error={fieldErrors.recommendation}>
          <Select id="recommendation" value={values.recommendation} onChange={set("recommendation")}>
            <option value="">Select recommendation</option>
            {FEEDBACK_RECOMMENDATIONS.map((r) => <option key={r} value={r}>{labelize(r)}</option>)}
          </Select>
        </FormField>
      </div>
      <FormField label="Strengths" htmlFor="strengths" required error={fieldErrors.strengths}>
        <Textarea id="strengths" rows={2} value={values.strengths} onChange={set("strengths")}
          placeholder="What did the learner do well?" />
      </FormField>
      <FormField label="Areas to improve" htmlFor="improvement_areas" required error={fieldErrors.improvement_areas}>
        <Textarea id="improvement_areas" rows={2} value={values.improvement_areas} onChange={set("improvement_areas")}
          placeholder="What needs more work?" />
      </FormField>
      <FormField label="Observed difficulties" htmlFor="observed_difficulties">
        <Textarea id="observed_difficulties" rows={2} value={values.observed_difficulties} onChange={set("observed_difficulties")}
          placeholder="Any specific difficulties noticed during the lesson" />
      </FormField>
      <FormField label="Instructor comments" htmlFor="instructor_comments" required error={fieldErrors.instructor_comments}>
        <Textarea id="instructor_comments" rows={3} value={values.instructor_comments} onChange={set("instructor_comments")}
          placeholder="Overall comments for the learner" />
      </FormField>
      <FormField label="Next steps" htmlFor="next_steps">
        <Textarea id="next_steps" rows={2} value={values.next_steps} onChange={set("next_steps")}
          placeholder="What to focus on next lesson" />
      </FormField>
      <FormField label="Private notes (staff/instructor only — not shown to learner or guardian)"
        htmlFor="instructor_private_notes">
        <Textarea id="instructor_private_notes" rows={2} value={values.instructor_private_notes}
          onChange={set("instructor_private_notes")} placeholder="Internal notes only" />
      </FormField>
      <div className="flex flex-wrap gap-3">
        {!isSubmitted ? (
          <Button type="button" variant="secondary" loading={saving === "draft"}
            disabled={saving !== null} onClick={() => void save("draft")}>
            Save draft
          </Button>
        ) : null}
        <Button type="submit" loading={saving === "submitted"} disabled={saving !== null}>
          {isSubmitted ? "Save correction" : "Submit report"}
        </Button>
        {onCancel ? <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button> : null}
      </div>
    </form>
  );
}
