"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { trainingService } from "@/services/training";
import { toast } from "@/stores/toast";
import { formatDate, formatDateTime, getApiError, labelize } from "@/utils/format";
import { Button, DetailRow, EmptyState, Select, StatusPill, Textarea } from "@/components/ui/primitives";
import { FormError, FormField } from "@/components/forms/fields";
import { READINESS_STATUSES, type ReadinessAssessment } from "@/types/training";
import {
  InstructorSelect, QueryPlaceholder, ReadinessNote, SectionCard,
  formatPercent, useInvalidateTraining, useTrainingRole,
} from "./shared";

function ReadinessCard({ assessment, heading }: { assessment: ReadinessAssessment; heading?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="flex flex-wrap items-center gap-2">
        {heading ? <h3 className="font-medium text-slate-900">{heading}</h3> : null}
        <StatusPill status={assessment.readiness_status} />
        <span className="text-xs text-slate-400">
          {formatDate(assessment.assessment_date)}
          {assessment.instructor_name ? ` · ${assessment.instructor_name}` : ""}
        </span>
      </div>
      <dl className="mt-2 divide-y divide-slate-100">
        <DetailRow label="Practical training" value={assessment.practical_training_status} />
        <DetailRow label="Skill summary" value={assessment.skill_assessment_summary} />
        <DetailRow label="Theory performance" value={assessment.theory_performance_summary} />
        <DetailRow label="Safety observations" value={assessment.safety_observations} />
        <DetailRow label="Additional practice needed" value={assessment.additional_practice_requirements} />
        <DetailRow label="Instructor remarks" value={assessment.instructor_remarks} />
      </dl>
    </div>
  );
}

export function ReadinessSection({ learnerId }: { learnerId: string }) {
  const { isStaff, canWriteTraining } = useTrainingRole();
  const invalidate = useInvalidateTraining();
  const query = useQuery({
    queryKey: ["learner-readiness", learnerId],
    queryFn: () => trainingService.readiness(learnerId),
  });
  const [showForm, setShowForm] = useState(false);
  const [status, setStatus] = useState("");
  const [fields, setFields] = useState({
    practical_training_status: "", skill_assessment_summary: "",
    theory_performance_summary: "", safety_observations: "",
    additional_practice_requirements: "", instructor_remarks: "",
  });
  const [instructorId, setInstructorId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const setField = (key: keyof typeof fields) => (e: React.ChangeEvent<HTMLTextAreaElement>) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!status) { setError("Select a readiness status."); return; }
    if (status === "recommended_for_test" && !fields.safety_observations.trim()) {
      setError("Safety observations are required before recommending a learner for the test.");
      return;
    }
    if (isStaff && !instructorId) { setError("Select the instructor making this assessment."); return; }
    setSaving(true); setError(null);
    try {
      await trainingService.createReadiness(learnerId, {
        readiness_status: status,
        practical_training_status: fields.practical_training_status.trim() || null,
        skill_assessment_summary: fields.skill_assessment_summary.trim() || null,
        theory_performance_summary: fields.theory_performance_summary.trim() || null,
        safety_observations: fields.safety_observations.trim() || null,
        additional_practice_requirements: fields.additional_practice_requirements.trim() || null,
        instructor_remarks: fields.instructor_remarks.trim() || null,
        ...(isStaff ? { instructor_id: instructorId } : {}),
      });
      toast.success("Readiness assessment saved.");
      setShowForm(false); setStatus("");
      setFields({ practical_training_status: "", skill_assessment_summary: "", theory_performance_summary: "", safety_observations: "", additional_practice_requirements: "", instructor_remarks: "" });
      invalidate();
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };

  if (query.isLoading || query.isError) {
    return (
      <SectionCard title="Test readiness">
        <QueryPlaceholder isLoading={query.isLoading} isError={query.isError}
          error={query.error} onRetry={() => query.refetch()} />
      </SectionCard>
    );
  }
  const data = query.data;
  if (!data) return null;
  const c = data.criteria;
  const history = data.history ?? [];
  const past = data.current ? history.filter((h) => h.id !== data.current?.id) : history;

  return (
    <div className="space-y-6">
      <ReadinessNote />
      <SectionCard title="Readiness criteria"
        subtitle="Evidence from lessons, skill assessments and internal practice tests. The instructor makes the final judgement.">
        <dl className="divide-y divide-slate-100">
          <DetailRow label="Lessons completed" value={`${c.lessons_completed} of ${c.lessons_total}`} />
          <DetailRow label="Essential skills competent (rating 4–5)"
            value={`${c.essential_skills_competent} of ${c.essential_skills_total}`} />
          <DetailRow label="Essential skills not assessed"
            value={c.essential_skills_not_assessed?.length ? c.essential_skills_not_assessed.join(", ") : "None"} />
          <DetailRow label="Skills requiring improvement"
            value={c.skills_requiring_improvement?.length ? c.skills_requiring_improvement.join(", ") : "None"} />
          <DetailRow label="Practice test attempts" value={String(c.theory_attempts)} />
          <DetailRow label="Best practice score" value={formatPercent(c.theory_best_score_percentage)} />
          <DetailRow label="Latest practice score" value={formatPercent(c.theory_latest_score_percentage)} />
        </dl>
      </SectionCard>

      <SectionCard title="Current readiness"
        action={canWriteTraining && !showForm ? (
          <Button onClick={() => setShowForm(true)}>Record readiness assessment</Button>
        ) : undefined}>
        {data.current ? (
          <ReadinessCard assessment={data.current} heading="Latest assessment" />
        ) : (
          <EmptyState title="Not evaluated yet"
            message="No readiness assessment has been recorded for this learner. Readiness is assessed by the instructor — it is never set automatically." />
        )}
        {canWriteTraining && showForm ? (
          <form onSubmit={submit} noValidate className="mt-5 space-y-4 border-t border-slate-100 pt-5">
            {error ? <FormError message={error} /> : null}
            {isStaff ? <InstructorSelect value={instructorId} onChange={setInstructorId} id="readiness-instructor" required /> : null}
            <FormField label="Readiness status" htmlFor="readiness_status" required>
              <Select id="readiness_status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Select status</option>
                {READINESS_STATUSES.map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
              </Select>
            </FormField>
            <FormField label="Practical training status" htmlFor="practical_training_status">
              <Textarea id="practical_training_status" rows={2} value={fields.practical_training_status} onChange={setField("practical_training_status")} />
            </FormField>
            <FormField label="Skill assessment summary" htmlFor="skill_assessment_summary">
              <Textarea id="skill_assessment_summary" rows={2} value={fields.skill_assessment_summary} onChange={setField("skill_assessment_summary")} />
            </FormField>
            <FormField label="Theory performance summary" htmlFor="theory_performance_summary">
              <Textarea id="theory_performance_summary" rows={2} value={fields.theory_performance_summary} onChange={setField("theory_performance_summary")} />
            </FormField>
            <FormField label="Safety observations" htmlFor="safety_observations"
              required={status === "recommended_for_test"}
              hint="Required before recommending the learner for the test.">
              <Textarea id="safety_observations" rows={2} value={fields.safety_observations} onChange={setField("safety_observations")} />
            </FormField>
            <FormField label="Additional practice requirements" htmlFor="additional_practice_requirements">
              <Textarea id="additional_practice_requirements" rows={2} value={fields.additional_practice_requirements} onChange={setField("additional_practice_requirements")} />
            </FormField>
            <FormField label="Instructor remarks" htmlFor="instructor_remarks">
              <Textarea id="instructor_remarks" rows={2} value={fields.instructor_remarks} onChange={setField("instructor_remarks")} />
            </FormField>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={saving}>Save readiness assessment</Button>
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            </div>
          </form>
        ) : null}
      </SectionCard>

      <SectionCard title="Readiness history">
        {past.length === 0 ? (
          <EmptyState title="No earlier assessments" message="Previous readiness assessments will be kept here." />
        ) : (
          <div className="space-y-4">
            {past.map((h) => (
              <div key={h.id}>
                <ReadinessCard assessment={h} />
                {h.created_at ? <p className="mt-1 text-xs text-slate-400">Recorded {formatDateTime(h.created_at)}</p> : null}
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
