"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { trainingService } from "@/services/training";
import { toast } from "@/stores/toast";
import { getApiError } from "@/utils/format";
import { Button, EmptyState, Input, cn } from "@/components/ui/primitives";
import { FormError } from "@/components/forms/fields";
import type { SkillAssessmentInput } from "@/types/training";
import { InstructorSelect, QueryPlaceholder, RatingDisplay, useInvalidateTraining, useTrainingRole } from "./shared";

export function SkillAssessmentForm({ learnerId, bookingId, enrollmentId, onDone, onCancel }: {
  learnerId: string; bookingId?: string; enrollmentId?: string | null;
  onDone?: () => void; onCancel?: () => void;
}) {
  const { isStaff } = useTrainingRole();
  const invalidate = useInvalidateTraining();
  const skillsQuery = useQuery({
    queryKey: ["learner-skills", learnerId],
    queryFn: () => trainingService.learnerSkills(learnerId),
  });
  // skillId -> rating (1-5) or null (explicit Not Assessed); absent = not included.
  const [ratings, setRatings] = useState<Record<string, number | null>>({});
  const [observations, setObservations] = useState<Record<string, string>>({});
  const [instructorId, setInstructorId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const categories = skillsQuery.data?.categories ?? [];
  const selectedCount = Object.keys(ratings).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCount === 0) { setError("Rate at least one skill (1–5 or Not Assessed) before saving."); return; }
    if (isStaff && !instructorId) { setError("Select the instructor this assessment is recorded for."); return; }
    const assessments: SkillAssessmentInput[] = Object.entries(ratings).map(([driving_skill_id, rating]) => ({
      driving_skill_id, rating,
      observation: observations[driving_skill_id]?.trim() || null,
    }));
    setSaving(true); setError(null);
    try {
      await trainingService.createSkillAssessments({
        learner_id: learnerId,
        ...(enrollmentId ? { enrollment_id: enrollmentId } : {}),
        ...(bookingId ? { booking_id: bookingId } : {}),
        ...(isStaff ? { instructor_id: instructorId } : {}),
        assessments,
      });
      toast.success(`Saved ${assessments.length} skill assessment${assessments.length === 1 ? "" : "s"}.`);
      setRatings({}); setObservations({});
      invalidate(); onDone?.();
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };

  if (skillsQuery.isLoading || skillsQuery.isError) {
    return <QueryPlaceholder isLoading={skillsQuery.isLoading} isError={skillsQuery.isError}
      error={skillsQuery.error} onRetry={() => skillsQuery.refetch()} />;
  }
  if (categories.length === 0 || categories.every((c) => c.skills.length === 0)) {
    return <EmptyState title="No applicable skills" message="No skill template applies to this learner yet. Staff can set one up under Training → Skill templates." />;
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {error ? <FormError message={error} /> : null}
      <p className="text-sm text-slate-500">
        Rate each skill you assessed (1 = needs a lot of work, 5 = confident and consistent),
        or mark it Not Assessed. Skills you leave untouched are not saved.
      </p>
      {isStaff ? <InstructorSelect value={instructorId} onChange={setInstructorId} id="assess-instructor" required /> : null}
      {categories.map((category) => (
        <fieldset key={category.id} className="space-y-3">
          <legend className="font-medium text-slate-900">{category.name}</legend>
          {category.skills.filter((s) => s.is_active).map((skill) => {
            const selected = skill.id in ratings ? ratings[skill.id] : undefined;
            return (
              <div key={skill.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-800">
                    {skill.name}
                    {skill.is_essential ? <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Essential</span> : null}
                  </p>
                  <span className="text-xs text-slate-400">
                    Current: <RatingDisplay rating={skill.current_rating} label={`Current rating for ${skill.name}`} />
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Rate ${skill.name}`}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" aria-pressed={selected === n}
                      aria-label={`${skill.name} rating ${n}`}
                      onClick={() => setRatings((r) => ({ ...r, [skill.id]: n }))}
                      className={cn("h-9 w-9 rounded-lg border text-sm font-semibold transition",
                        selected === n ? "border-amber-500 bg-amber-500 text-slate-900" : "border-slate-300 bg-white text-slate-700 hover:border-amber-400")}>
                      {n}
                    </button>
                  ))}
                  <button type="button" aria-pressed={selected === null}
                    aria-label={`Mark ${skill.name} not assessed`}
                    onClick={() => setRatings((r) => ({ ...r, [skill.id]: null }))}
                    className={cn("h-9 rounded-lg border px-3 text-sm font-medium transition",
                      selected === null ? "border-slate-700 bg-slate-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-500")}>
                    Not Assessed
                  </button>
                  {selected !== undefined ? (
                    <button type="button" className="text-xs text-slate-500 underline"
                      aria-label={`Clear rating for ${skill.name}`}
                      onClick={() => setRatings((r) => { const next = { ...r }; delete next[skill.id]; return next; })}>
                      Clear
                    </button>
                  ) : null}
                </div>
                <label className="mt-2 block">
                  <span className="sr-only">Observation for {skill.name}</span>
                  <Input aria-label={`Observation for ${skill.name}`} placeholder="Observation (optional)"
                    value={observations[skill.id] ?? ""}
                    onChange={(e) => setObservations((o) => ({ ...o, [skill.id]: e.target.value }))} />
                </label>
              </div>
            );
          })}
        </fieldset>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={saving}>Save assessments{selectedCount ? ` (${selectedCount})` : ""}</Button>
        {onCancel ? <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button> : null}
      </div>
    </form>
  );
}
