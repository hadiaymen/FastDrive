"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, GraduationCap, Settings2 } from "lucide-react";
import { guardianService, trainingService } from "@/services/training";
import { formatDate, formatDateTime } from "@/utils/format";
import { Button, Card, EmptyState, PageHeader, StatusPill } from "@/components/ui/primitives";
import { Pagination, SearchInput } from "@/components/tables/data-table";
import {
  InternalPracticeNote, LessonHistoryList, QueryPlaceholder, SectionCard, StatCard,
  formatPercent, useTrainingRole,
} from "@/features/training/shared";

function StaffDashboard() {
  const dashboard = useQuery({ queryKey: ["training-dashboard"], queryFn: () => trainingService.dashboard() });
  const pending = useQuery({
    queryKey: ["pending-feedback", 1],
    queryFn: () => trainingService.pendingFeedback({ page: 1, page_size: 10 }),
  });
  const readiness = useQuery({
    queryKey: ["readiness-pending"],
    queryFn: () => trainingService.readinessPending(),
  });
  const d = dashboard.data;
  return (
    <div className="space-y-6">
      {dashboard.isLoading || dashboard.isError ? (
        <Card className="p-5">
          <QueryPlaceholder isLoading={dashboard.isLoading} isError={dashboard.isError}
            error={dashboard.error} onRetry={() => dashboard.refetch()} rows={2} />
        </Card>
      ) : d ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <StatCard label="Active learners in training" value={d.active_learners_in_training} />
          <StatCard label="Completed lessons" value={d.completed_lessons_total} />
          <StatCard label="Pending lesson reports" value={d.pending_reports}
            hint="Completed lessons without a submitted report" />
          <StatCard label="Learners requiring improvement" value={d.learners_requiring_improvement}
            hint="Skill rated 1–2 or high-priority recommendation open" />
          <StatCard label="Pending skill assessments" value={d.pending_skill_assessments}
            hint="Learners with completed lessons but no skill assessment" />
          <StatCard label="Awaiting readiness assessment" value={d.learners_awaiting_readiness} />
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Pending lesson reports">
          {pending.isLoading || pending.isError ? (
            <QueryPlaceholder isLoading={pending.isLoading} isError={pending.isError}
              error={pending.error} onRetry={() => pending.refetch()} />
          ) : (
            <LessonHistoryList items={pending.data?.items ?? []} showLearner />
          )}
        </SectionCard>
        <SectionCard title="Learners awaiting readiness"
          subtitle="Internal school assessment — not an RTO decision.">
          {readiness.isLoading || readiness.isError ? (
            <QueryPlaceholder isLoading={readiness.isLoading} isError={readiness.isError}
              error={readiness.error} onRetry={() => readiness.refetch()} />
          ) : (readiness.data ?? []).length === 0 ? (
            <EmptyState title="Nobody awaiting readiness" message="Learners who still need a readiness assessment will appear here." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {(readiness.data ?? []).map((learner) => (
                <li key={learner.learner_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/training/learners/${learner.learner_id}`}
                      className="font-medium text-slate-900 hover:underline">
                      {learner.learner_name ?? learner.full_name ?? learner.learner_code ?? "Learner"}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {learner.learner_code ?? ""}{learner.course_name ? ` · ${learner.course_name}` : ""}
                      {learner.completed_lessons != null ? ` · ${learner.completed_lessons} lessons completed` : ""}
                    </p>
                  </div>
                  {(learner.readiness_status ?? learner.latest_readiness_status) ? (
                    <StatusPill status={(learner.readiness_status ?? learner.latest_readiness_status) as string} />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Recent practice test activity">
          <InternalPracticeNote className="mb-3" />
          {!d || d.recent_theory_attempts.length === 0 ? (
            <EmptyState title="No practice attempts yet" message="Recent internal practice test attempts will appear here." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.recent_theory_attempts.map((attempt, i) => (
                <li key={attempt.attempt_id ?? attempt.id ?? i} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0 flex-1">
                    {attempt.learner_id ? (
                      <Link href={`/training/learners/${attempt.learner_id}`} className="font-medium text-slate-900 hover:underline">
                        {attempt.learner_name ?? "Learner"}
                      </Link>
                    ) : <span className="font-medium text-slate-900">{attempt.learner_name ?? "Learner"}</span>}
                    <p className="text-xs text-slate-500">
                      {attempt.test_title ?? "Practice test"}
                      {attempt.submitted_at ? ` · ${formatDateTime(attempt.submitted_at)}` : ""}
                    </p>
                  </div>
                  <span className="font-semibold">{formatPercent(attempt.score_percentage)}</span>
                  {attempt.result_status ? <StatusPill status={attempt.result_status} /> : null}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Recent lesson feedback">
          {!d || d.recent_feedback.length === 0 ? (
            <EmptyState title="No feedback yet" message="Recently submitted lesson reports will appear here." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.recent_feedback.map((feedback) => (
                <li key={feedback.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0 flex-1">
                    {feedback.booking_id ? (
                      <Link href={`/training/lessons/${feedback.booking_id}`} className="font-medium text-slate-900 hover:underline">
                        {feedback.learner_name ?? feedback.booking_code ?? "Lesson report"}
                      </Link>
                    ) : <span className="font-medium text-slate-900">{feedback.learner_name ?? "Lesson report"}</span>}
                    <p className="text-xs text-slate-500">
                      {feedback.instructor_name ?? ""}
                      {feedback.lesson_date ? ` · ${formatDate(feedback.lesson_date)}` : ""}
                      {feedback.course_name ? ` · ${feedback.course_name}` : ""}
                    </p>
                  </div>
                  {feedback.lesson_outcome ? <StatusPill status={feedback.lesson_outcome} /> : null}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

function InstructorDashboard() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const dashboard = useQuery({
    queryKey: ["instructor-dashboard"],
    queryFn: () => trainingService.instructorDashboard(),
  });
  const learners = useQuery({
    queryKey: ["instructor-learners", search, page],
    queryFn: () => trainingService.instructorLearners({ search: search || undefined, page, page_size: 20 }),
  });
  const d = dashboard.data;
  return (
    <div className="space-y-6">
      {dashboard.isLoading || dashboard.isError ? (
        <Card className="p-5">
          <QueryPlaceholder isLoading={dashboard.isLoading} isError={dashboard.isError}
            error={dashboard.error} onRetry={() => dashboard.refetch()} rows={2} />
        </Card>
      ) : d ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <StatCard label="My assigned learners" value={d.assigned_learners_count} />
          <StatCard label="Completed lessons" value={d.completed_lessons_count} />
          <StatCard label="Pending feedback reports" value={d.pending_reports_count}
            hint="Your completed lessons without a submitted report" />
        </div>
      ) : null}

      <SectionCard title="Pending feedback">
        {dashboard.isLoading ? (
          <QueryPlaceholder isLoading error={null} isError={false} onRetry={() => dashboard.refetch()} />
        ) : !d || d.pending_feedback.length === 0 ? (
          <EmptyState title="No pending feedback" message="Completed lessons waiting for your report will appear here." />
        ) : (
          <LessonHistoryList items={d.pending_feedback} showLearner />
        )}
      </SectionCard>

      {d && d.learners_requiring_attention.length > 0 ? (
        <SectionCard title="Learners requiring attention">
          <ul className="divide-y divide-slate-100">
            {d.learners_requiring_attention.map((learner) => (
              <li key={learner.learner_id} className="py-3">
                <Link href={`/training/learners/${learner.learner_id}`} className="font-medium text-slate-900 hover:underline">
                  {learner.learner_name}
                </Link>
                <p className="text-xs text-slate-500">{learner.reason}</p>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      <SectionCard title="My assigned learners"
        action={<SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }}
          placeholder="Search learners" label="Search assigned learners" />}>
        {learners.isLoading || learners.isError ? (
          <QueryPlaceholder isLoading={learners.isLoading} isError={learners.isError}
            error={learners.error} onRetry={() => learners.refetch()} />
        ) : (learners.data?.items ?? []).length === 0 ? (
          <EmptyState title="No assigned learners" message="Learners you have lessons with will appear here." />
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {(learners.data?.items ?? []).map((learner) => (
                <li key={learner.learner_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/training/learners/${learner.learner_id}`} className="font-medium text-slate-900 hover:underline">
                      {learner.full_name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {learner.learner_code}{learner.course_name ? ` · ${learner.course_name}` : ""}
                      {` · ${learner.completed_lessons} completed`}
                      {learner.remaining_lessons != null ? ` · ${learner.remaining_lessons} remaining` : ""}
                      {learner.skills_requiring_attention_count > 0
                        ? ` · ${learner.skills_requiring_attention_count} skill${learner.skills_requiring_attention_count === 1 ? "" : "s"} need attention` : ""}
                    </p>
                    <p className="text-xs text-slate-400">
                      {learner.latest_lesson_at ? `Latest lesson ${formatDate(learner.latest_lesson_at)}` : "No lessons yet"}
                      {learner.latest_feedback_at ? ` · feedback ${formatDate(learner.latest_feedback_at)}` : ""}
                      {learner.latest_theory_score_percentage != null
                        ? ` · latest practice score ${formatPercent(learner.latest_theory_score_percentage)}` : ""}
                    </p>
                  </div>
                  {learner.readiness_status ? <StatusPill status={learner.readiness_status} /> : null}
                </li>
              ))}
            </ul>
            {learners.data ? (
              <Pagination page={learners.data.page} pageSize={learners.data.page_size}
                total={learners.data.total} onPageChange={setPage} />
            ) : null}
          </>
        )}
      </SectionCard>

      {d && d.recent_reports.length > 0 ? (
        <SectionCard title="My recent reports">
          <ul className="divide-y divide-slate-100">
            {d.recent_reports.map((report) => (
              <li key={report.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <div className="min-w-0 flex-1">
                  {report.booking_id ? (
                    <Link href={`/training/lessons/${report.booking_id}`} className="font-medium text-slate-900 hover:underline">
                      {report.learner_name ?? report.booking_code ?? "Lesson report"}
                    </Link>
                  ) : <span className="font-medium text-slate-900">{report.learner_name ?? "Lesson report"}</span>}
                  <p className="text-xs text-slate-500">
                    {report.lesson_date ? formatDate(report.lesson_date) : ""}
                    {report.course_name ? ` · ${report.course_name}` : ""}
                  </p>
                </div>
                {report.lesson_outcome ? <StatusPill status={report.lesson_outcome} /> : null}
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </div>
  );
}

function GuardianTraining() {
  const links = useQuery({ queryKey: ["guardian-learners"], queryFn: () => guardianService.learners() });
  return (
    <SectionCard title="Linked learners"
      subtitle="Training progress for learners linked to your guardian account.">
      {links.isLoading || links.isError ? (
        <QueryPlaceholder isLoading={links.isLoading} isError={links.isError}
          error={links.error} onRetry={() => links.refetch()} />
      ) : (links.data ?? []).length === 0 ? (
        <EmptyState title="No linked learners yet"
          message="Once the school approves your guardian access, linked learners will appear here." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {(links.data ?? []).map((link) => (
            <li key={link.learner_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-900">{link.full_name}</p>
                <p className="text-xs text-slate-500">
                  {link.learner_code}{link.relationship ? ` · ${link.relationship}` : ""}
                  {link.approved_at ? ` · approved ${formatDate(link.approved_at)}` : ""}
                </p>
              </div>
              <Link href={`/training/learners/${link.learner_id}`}>
                <Button variant="secondary">View progress</Button>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

export default function TrainingPage() {
  const { user, isStaff, isInstructor, isLearner, isGuardian } = useTrainingRole();
  return (
    <div>
      <PageHeader title="Training"
        subtitle="Lesson reports, skill assessments, practice tests and readiness."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/practice-tests"><Button variant="secondary"><ClipboardList className="h-4 w-4" /> Practice tests</Button></Link>
            <Link href="/training/skills"><Button variant="secondary"><Settings2 className="h-4 w-4" /> Skill templates</Button></Link>
          </div>
        } />
      {isStaff ? <StaffDashboard /> : null}
      {isInstructor ? <InstructorDashboard /> : null}
      {isGuardian ? <GuardianTraining /> : null}
      {isLearner ? (
        <Card className="p-6">
          <h2 className="font-semibold text-slate-900">My training progress</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            See your lesson history, instructor feedback, skill ratings, internal practice test
            results and readiness assessment in one place.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {user?.learner_id ? (
              <Link href={`/training/learners/${user.learner_id}`}>
                <Button><GraduationCap className="h-4 w-4" /> View my progress</Button>
              </Link>
            ) : (
              <p className="text-sm text-slate-500">Your learner profile is not linked yet — please contact the office.</p>
            )}
            <Link href="/practice-tests"><Button variant="secondary">Take a practice test</Button></Link>
          </div>
        </Card>
      ) : null}
      {!isStaff && !isInstructor && !isLearner && !isGuardian ? (
        <Card><EmptyState title="Training" message="Sign in with a staff, instructor, learner or guardian account to view training." /></Card>
      ) : null}
    </div>
  );
}
