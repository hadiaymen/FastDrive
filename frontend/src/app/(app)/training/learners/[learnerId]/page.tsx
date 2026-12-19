"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ClipboardList, GraduationCap } from "lucide-react";
import { practiceTestService, trainingService } from "@/services/training";
import { formatDate, formatDateTime, labelize } from "@/utils/format";
import {
  Button, Card, DetailRow, EmptyState, Input, PageHeader, Skeleton, StatusPill, cn,
} from "@/components/ui/primitives";
import { CheckboxField } from "@/components/forms/fields";
import { Dialog } from "@/components/dialogs/dialog";
import { FilterSelect, Pagination } from "@/components/tables/data-table";
import { ProgressCharts } from "@/features/training/progress-charts";
import { ReadinessSection } from "@/features/training/readiness-section";
import { SkillAssessmentForm } from "@/features/training/skill-assessment-form";
import {
  AddRecommendationForm, FeedbackView, InternalPracticeNote, LessonHistoryList,
  QueryPlaceholder, RatingDisplay, ReadinessNote, RecommendationList, SectionCard,
  TrendBadge, formatPercent, formatRating, useTrainingRole,
} from "@/features/training/shared";
import type { LearnerProgress } from "@/types/training";

const TABS = [
  "Overview", "Lesson History", "Skill Assessment", "Theory Tests",
  "Instructor Feedback", "Readiness", "Recommendations",
] as const;
type Tab = (typeof TABS)[number];

function DimensionCard({ title, headline, lines, basis }: {
  title: string; headline: string; lines: string[]; basis?: string;
}) {
  return (
    <Card className="p-5">
      <p className="text-sm font-medium text-slate-500">{title}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{headline}</p>
      {lines.map((line) => <p key={line} className="mt-1 text-sm text-slate-600">{line}</p>)}
      {basis ? <p className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-400">Basis: {basis}</p> : null}
    </Card>
  );
}

function OverviewTab({ progress, learnerId, onTab }: {
  progress: LearnerProgress; learnerId: string; onTab: (t: Tab) => void;
}) {
  const { canWriteTraining } = useTrainingRole();
  const e = progress.enrollment;
  const s = progress.skills;
  const t = progress.theory;
  const r = progress.readiness;
  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-500">
        Progress is shown as separate dimensions — lessons, skills, theory and readiness are
        tracked independently, not combined into one score.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DimensionCard title="Lessons"
          headline={e ? formatPercent(e.lesson_completion_percentage) : "No enrollment"}
          lines={e ? [
            `${e.completed_lessons} of ${e.total_lessons} lessons completed`,
            `${e.upcoming_lessons} upcoming · ${e.remaining_lessons} remaining`,
            `${e.cancelled_lessons} cancelled · ${e.no_show_lessons} no-show · ${e.extra_lessons} extra`,
          ] : ["No active enrollment found for this learner."]}
          basis={e?.basis} />
        <DimensionCard title="Skills"
          headline={formatPercent(s.skill_progress_percentage)}
          lines={[
            `${s.assessed} of ${s.applicable} skills assessed`,
            `${s.competent} competent (4–5) · ${s.requiring_improvement} need improvement (1–2)`,
            `${s.not_assessed} not assessed · average rating ${formatRating(s.average_current_rating)}`,
          ]}
          basis={s.basis} />
        <DimensionCard title="Theory (internal practice)"
          headline={t.attempts > 0 ? formatPercent(t.latest_score_percentage) : "No attempts"}
          lines={[
            `${t.attempts} practice attempt${t.attempts === 1 ? "" : "s"}`,
            `Best ${formatPercent(t.highest_score_percentage)} · average ${formatPercent(t.average_score_percentage)}`,
            t.latest_attempt_at ? `Latest attempt ${formatDate(t.latest_attempt_at)}` : "No practice test taken yet",
          ]}
          basis={t.basis} />
        <Card className="p-5">
          <p className="text-sm font-medium text-slate-500">Readiness (internal assessment)</p>
          <p className="mt-2"><StatusPill status={r.status} /></p>
          {r.assessed_at ? <p className="mt-2 text-sm text-slate-600">Assessed {formatDate(r.assessed_at)}{r.instructor_name ? ` by ${r.instructor_name}` : ""}</p> : null}
          {r.remarks ? <p className="mt-1 text-sm text-slate-600">{r.remarks}</p> : null}
          <p className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-400">
            Basis: instructor judgement from lessons, skills, safety and theory — never set automatically.
          </p>
          <button type="button" onClick={() => onTab("Readiness")}
            className="mt-2 text-sm font-medium text-amber-700 hover:underline">View readiness details</button>
        </Card>
      </div>

      <ProgressCharts charts={progress.charts} />

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Latest lesson feedback"
          action={<button type="button" onClick={() => onTab("Instructor Feedback")} className="text-sm font-medium text-amber-700 hover:underline">All feedback</button>}>
          {progress.latest_feedback ? (
            <div className="text-sm text-slate-700">
              <div className="flex flex-wrap items-center gap-2">
                {progress.latest_feedback.lesson_outcome ? <StatusPill status={progress.latest_feedback.lesson_outcome} /> : null}
                {progress.latest_feedback.recommendation ? <StatusPill status={progress.latest_feedback.recommendation} /> : null}
                <span className="text-xs text-slate-400">
                  {progress.latest_feedback.lesson_date ? formatDate(progress.latest_feedback.lesson_date) : ""}
                  {progress.latest_feedback.instructor_name ? ` · ${progress.latest_feedback.instructor_name}` : ""}
                </span>
              </div>
              {progress.latest_feedback.strengths ? <p className="mt-2"><span className="font-medium">Strengths:</span> {progress.latest_feedback.strengths}</p> : null}
              {progress.latest_feedback.improvement_areas ? <p className="mt-1"><span className="font-medium">To improve:</span> {progress.latest_feedback.improvement_areas}</p> : null}
              {progress.latest_feedback.instructor_comments ? <p className="mt-1">{progress.latest_feedback.instructor_comments}</p> : null}
              {progress.latest_feedback.booking_id ? (
                <Link href={`/training/lessons/${progress.latest_feedback.booking_id}`}
                  className="mt-2 inline-block font-medium text-amber-700 hover:underline">Open lesson</Link>
              ) : null}
            </div>
          ) : (
            <EmptyState title="No feedback yet" message="Submitted lesson reports will appear here." />
          )}
        </SectionCard>
        <SectionCard title="Open recommendations"
          action={<button type="button" onClick={() => onTab("Recommendations")} className="text-sm font-medium text-amber-700 hover:underline">All recommendations</button>}>
          <RecommendationList learnerId={learnerId}
            recommendations={progress.recommendations ?? []} canManage={canWriteTraining} />
        </SectionCard>
      </div>
      <ReadinessNote />
    </div>
  );
}

function LessonHistoryTab({ learnerId }: { learnerId: string }) {
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [completedOnly, setCompletedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["lesson-history", learnerId, status, dateFrom, dateTo, completedOnly, page],
    queryFn: () => trainingService.lessonHistory(learnerId, {
      status: status || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      completed_only: completedOnly || undefined,
      page, page_size: 20,
    }),
  });
  return (
    <SectionCard title="Lesson history">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <FilterSelect label="Filter by lesson status" value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          options={[
            { value: "", label: "All statuses" },
            { value: "scheduled", label: "Scheduled" },
            { value: "confirmed", label: "Confirmed" },
            { value: "completed", label: "Completed" },
            { value: "cancelled", label: "Cancelled" },
            { value: "no_show", label: "No Show" },
          ]} />
        <label className="text-sm text-slate-600">
          <span className="mb-1 block font-medium">From date</span>
          <Input aria-label="Lessons from date" type="date" value={dateFrom}
            onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="w-auto" />
        </label>
        <label className="text-sm text-slate-600">
          <span className="mb-1 block font-medium">To date</span>
          <Input aria-label="Lessons to date" type="date" value={dateTo}
            onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="w-auto" />
        </label>
        <CheckboxField label="Completed only" htmlFor="completed-only" checked={completedOnly}
          onChange={(e) => { setCompletedOnly(e.target.checked); setPage(1); }} />
      </div>
      {query.isLoading || query.isError ? (
        <QueryPlaceholder isLoading={query.isLoading} isError={query.isError}
          error={query.error} onRetry={() => query.refetch()} />
      ) : query.data ? (
        <>
          {query.data.summary ? (
            <div className="mb-4 grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Completed lessons</p><p className="text-lg font-bold">{query.data.summary.total_completed}</p></div>
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Reports submitted</p><p className="text-lg font-bold">{query.data.summary.reports_submitted}</p></div>
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Reports pending</p><p className="text-lg font-bold">{query.data.summary.reports_pending}</p></div>
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Latest completed</p><p className="text-sm font-semibold">{formatDate(query.data.summary.latest_completed_at)}</p></div>
            </div>
          ) : null}
          <LessonHistoryList items={query.data.items} />
          <Pagination page={query.data.page} pageSize={query.data.page_size}
            total={query.data.total} onPageChange={setPage} />
        </>
      ) : null}
    </SectionCard>
  );
}

function SkillsTab({ learnerId }: { learnerId: string }) {
  const { canWriteTraining } = useTrainingRole();
  const [assessOpen, setAssessOpen] = useState(false);
  const query = useQuery({
    queryKey: ["learner-skills", learnerId],
    queryFn: () => trainingService.learnerSkills(learnerId),
  });
  return (
    <div className="space-y-6">
      <SectionCard title="Skill assessment"
        subtitle={query.data?.vehicle_type ? `Template for ${labelize(query.data.vehicle_type)}` : undefined}
        action={canWriteTraining ? <Button onClick={() => setAssessOpen(true)}>Assess skills</Button> : undefined}>
        {query.isLoading || query.isError ? (
          <QueryPlaceholder isLoading={query.isLoading} isError={query.isError}
            error={query.error} onRetry={() => query.refetch()} />
        ) : query.data ? (
          <>
            <p className="mb-4 text-sm text-slate-600">
              {query.data.summary.assessed_skills} of {query.data.summary.applicable_skills} assessed ·{" "}
              {query.data.summary.competent_skills} competent ·{" "}
              {query.data.summary.requiring_improvement} requiring improvement ·{" "}
              {query.data.summary.not_assessed} not assessed
            </p>
            {query.data.categories.length === 0 ? (
              <EmptyState title="No skill template" message="No skills apply to this learner yet." />
            ) : query.data.categories.map((category) => (
              <div key={category.id} className="mb-5">
                <h3 className="mb-2 font-medium text-slate-900">{category.name}</h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50">
                        <th scope="col" className="px-3 py-2 font-medium text-slate-500">Skill</th>
                        <th scope="col" className="px-3 py-2 font-medium text-slate-500">Current</th>
                        <th scope="col" className="px-3 py-2 font-medium text-slate-500">Previous</th>
                        <th scope="col" className="px-3 py-2 font-medium text-slate-500">Trend</th>
                        <th scope="col" className="px-3 py-2 font-medium text-slate-500">Last assessed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {category.skills.map((skill) => (
                        <tr key={skill.id} className="border-b border-slate-100 last:border-0">
                          <td className="px-3 py-2">
                            <span className="font-medium text-slate-800">{skill.name}</span>
                            {skill.is_essential ? <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Essential</span> : null}
                            {skill.current_observation ? <span className="block text-xs text-slate-400">{skill.current_observation}</span> : null}
                          </td>
                          <td className="px-3 py-2"><RatingDisplay rating={skill.current_rating} label={`Current rating for ${skill.name}`} /></td>
                          <td className="px-3 py-2"><RatingDisplay rating={skill.previous_rating} label={`Previous rating for ${skill.name}`} /></td>
                          <td className="px-3 py-2"><TrendBadge trend={skill.trend} /></td>
                          <td className="px-3 py-2 text-slate-600">
                            {skill.last_assessed_at ? formatDate(skill.last_assessed_at) : "—"}
                            {skill.last_instructor_name ? <span className="block text-xs text-slate-400">{skill.last_instructor_name} · {skill.assessment_count} assessment{skill.assessment_count === 1 ? "" : "s"}</span> : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </>
        ) : null}
      </SectionCard>
      <Dialog open={assessOpen} title="Assess skills" onClose={() => setAssessOpen(false)} wide>
        <SkillAssessmentForm learnerId={learnerId}
          onDone={() => setAssessOpen(false)} onCancel={() => setAssessOpen(false)} />
      </Dialog>
    </div>
  );
}

function TheoryTab({ learnerId }: { learnerId: string }) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["practice-test-history", learnerId, page],
    queryFn: () => practiceTestService.history(learnerId, { page, page_size: 20 }),
  });
  return (
    <div className="space-y-6">
      <InternalPracticeNote />
      <SectionCard title="Theory practice tests"
        action={<Link href="/practice-tests"><Button variant="secondary"><ClipboardList className="h-4 w-4" /> Practice tests</Button></Link>}>
        {query.isLoading || query.isError ? (
          <QueryPlaceholder isLoading={query.isLoading} isError={query.isError}
            error={query.error} onRetry={() => query.refetch()} />
        ) : query.data ? (
          <>
            <dl className="mb-4 grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">Attempts</dt><dd className="text-lg font-bold">{query.data.summary.attempts}</dd></div>
              <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">Best score</dt><dd className="text-lg font-bold">{formatPercent(query.data.summary.highest)}</dd></div>
              <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">Latest score</dt><dd className="text-lg font-bold">{formatPercent(query.data.summary.latest)}</dd></div>
              <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">Average score</dt><dd className="text-lg font-bold">{formatPercent(query.data.summary.average)}</dd></div>
            </dl>
            {query.data.summary.category_performance?.length ? (
              <div className="mb-4">
                <h3 className="mb-2 text-sm font-medium text-slate-900">Category performance</h3>
                <ul className="space-y-1 text-sm text-slate-600">
                  {query.data.summary.category_performance.map((c) => (
                    <li key={c.category_name}>{c.category_name}: {c.correct} of {c.total} correct</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {query.data.items.length === 0 ? (
              <EmptyState title="No practice attempts yet"
                message="Internal practice test attempts will appear here." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {query.data.items.map((attempt, i) => (
                  <li key={attempt.attempt_id ?? attempt.id ?? i} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900">{attempt.test_title ?? "Practice test"}</p>
                      <p className="text-xs text-slate-500">
                        {attempt.submitted_at ? formatDateTime(attempt.submitted_at) : attempt.started_at ? formatDateTime(attempt.started_at) : ""}
                        {attempt.total_questions ? ` · ${attempt.correct_answers ?? 0}/${attempt.total_questions} correct` : ""}
                      </p>
                    </div>
                    <span className="font-semibold text-slate-900">{formatPercent(attempt.score_percentage)}</span>
                    {attempt.result_status ? <StatusPill status={attempt.result_status} /> : null}
                    {attempt.attempt_status ? <StatusPill status={attempt.attempt_status} /> : null}
                  </li>
                ))}
              </ul>
            )}
            <Pagination page={query.data.page} pageSize={query.data.page_size}
              total={query.data.total} onPageChange={setPage} />
          </>
        ) : null}
      </SectionCard>
    </div>
  );
}

function FeedbackTab({ learnerId }: { learnerId: string }) {
  const { isStaff, isInstructor } = useTrainingRole();
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["learner-feedback", learnerId, page],
    queryFn: () => trainingService.learnerFeedback(learnerId, { page, page_size: 10 }),
  });
  return (
    <SectionCard title="Instructor feedback">
      {query.isLoading || query.isError ? (
        <QueryPlaceholder isLoading={query.isLoading} isError={query.isError}
          error={query.error} onRetry={() => query.refetch()} />
      ) : query.data ? (
        query.data.items.length === 0 ? (
          <EmptyState title="No feedback yet" message="Submitted lesson reports will appear here." />
        ) : (
          <>
            <div className="space-y-6">
              {query.data.items.map((feedback) => (
                <article key={feedback.id} className="border-b border-slate-100 pb-5 last:border-0">
                  <p className="mb-2 text-sm text-slate-500">
                    {feedback.booking_code ?? "Lesson"}
                    {feedback.lesson_date ? ` · ${formatDate(feedback.lesson_date)}` : ""}
                    {feedback.instructor_name ? ` · ${feedback.instructor_name}` : ""}
                    {feedback.course_name ? ` · ${feedback.course_name}` : ""}
                  </p>
                  <FeedbackView feedback={feedback} showPrivateNotes={isStaff || isInstructor} />
                  <Link href={`/training/lessons/${feedback.booking_id}`}
                    className="mt-2 inline-block text-sm font-medium text-amber-700 hover:underline">Open lesson</Link>
                </article>
              ))}
            </div>
            <Pagination page={query.data.page} pageSize={query.data.page_size}
              total={query.data.total} onPageChange={setPage} />
          </>
        )
      ) : null}
    </SectionCard>
  );
}

function RecommendationsTab({ learnerId }: { learnerId: string }) {
  const { canWriteTraining } = useTrainingRole();
  const [filter, setFilter] = useState("");
  const query = useQuery({
    queryKey: ["learner-recommendations", learnerId, filter],
    queryFn: () => trainingService.recommendations(learnerId, { review_status: filter || undefined }),
  });
  return (
    <div className="space-y-6">
      <SectionCard title="Recommendations"
        action={
          <FilterSelect label="Filter by review status" value={filter} onChange={setFilter}
            options={[
              { value: "", label: "All statuses" },
              { value: "pending", label: "Pending" },
              { value: "reviewed", label: "Reviewed" },
              { value: "completed", label: "Completed" },
            ]} />
        }>
        {query.isLoading || query.isError ? (
          <QueryPlaceholder isLoading={query.isLoading} isError={query.isError}
            error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <RecommendationList learnerId={learnerId}
            recommendations={query.data ?? []} canManage={canWriteTraining} />
        )}
      </SectionCard>
      {canWriteTraining ? (
        <SectionCard title="Add a recommendation">
          <AddRecommendationForm learnerId={learnerId} />
        </SectionCard>
      ) : null}
    </div>
  );
}

export default function LearnerProgressPage() {
  const params = useParams<{ learnerId: string }>();
  const learnerId = params.learnerId;
  const [tab, setTab] = useState<Tab>("Overview");
  const progress = useQuery({
    queryKey: ["learner-progress", learnerId],
    queryFn: () => trainingService.progress(learnerId),
  });

  if (progress.isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading training progress">
        <Skeleton className="h-9 w-64" /><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (progress.isError || !progress.data) {
    return (
      <Card>
        <QueryPlaceholder isLoading={false} isError error={progress.error}
          onRetry={() => progress.refetch()} />
      </Card>
    );
  }
  const p = progress.data;
  return (
    <div>
      <Link href="/training" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to training
      </Link>
      <PageHeader title={`${p.learner.full_name} — training progress`}
        subtitle={`${p.learner.learner_code}${p.course ? ` · ${p.course.name}` : ""} · ${labelize(p.learner.status)}`}
        action={
          <Link href={`/learners/${learnerId}`}>
            <Button variant="secondary"><GraduationCap className="h-4 w-4" /> Learner profile</Button>
          </Link>
        } />
      <div className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="Training progress sections">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition",
              tab === t ? "border-amber-500 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800")}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Overview" ? <OverviewTab progress={p} learnerId={learnerId} onTab={setTab} /> : null}
      {tab === "Lesson History" ? <LessonHistoryTab learnerId={learnerId} /> : null}
      {tab === "Skill Assessment" ? <SkillsTab learnerId={learnerId} /> : null}
      {tab === "Theory Tests" ? <TheoryTab learnerId={learnerId} /> : null}
      {tab === "Instructor Feedback" ? <FeedbackTab learnerId={learnerId} /> : null}
      {tab === "Readiness" ? <ReadinessSection learnerId={learnerId} /> : null}
      {tab === "Recommendations" ? <RecommendationsTab learnerId={learnerId} /> : null}
      <dl className="sr-only"><DetailRow label="Learner" value={p.learner.full_name} /></dl>
    </div>
  );
}
