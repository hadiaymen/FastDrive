"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Clock, ListChecks, Pencil, Play, Target } from "lucide-react";
import { practiceTestService } from "@/services/training";
import { formatDateTime, getApiError, labelize } from "@/utils/format";
import {
  Button, Card, DetailRow, EmptyState, PageHeader, Skeleton, StatusPill,
} from "@/components/ui/primitives";
import { Dialog } from "@/components/dialogs/dialog";
import { PracticeTestForm } from "@/features/training/practice-test-forms";
import {
  InternalPracticeNote, QueryPlaceholder, SectionCard, attemptStorageKey, formatPercent, useTrainingRole,
} from "@/features/training/shared";

export default function PracticeTestDetailPage() {
  const params = useParams<{ testId: string }>();
  const testId = params.testId;
  const router = useRouter();
  const { user, isStaff, isLearner } = useTrainingRole();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const query = useQuery({
    queryKey: ["practice-test", testId],
    queryFn: () => practiceTestService.get(testId),
  });
  const categories = useQuery({
    queryKey: ["theory-categories"],
    queryFn: () => practiceTestService.categories(),
  });
  const history = useQuery({
    queryKey: ["practice-test-history", user?.learner_id, "detail"],
    queryFn: () => practiceTestService.history(user?.learner_id as string, { page: 1, page_size: 50 }),
    enabled: isLearner && Boolean(user?.learner_id),
  });

  const start = async () => {
    setStarting(true); setStartError(null);
    try {
      const payload = await practiceTestService.start(testId);
      try {
        window.sessionStorage.setItem(
          attemptStorageKey(payload.attempt_id),
          JSON.stringify({ payload, answers: {} }),
        );
      } catch { /* sessionStorage unavailable; attempt page will explain */ }
      router.push(`/practice-tests/attempt/${payload.attempt_id}`);
    } catch (err) {
      setStartError(getApiError(err).detail);
      setStarting(false);
    }
  };

  if (query.isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading practice test">
        <Skeleton className="h-9 w-64" /><Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Card>
        <QueryPlaceholder isLoading={false} isError error={query.error} onRetry={() => query.refetch()} />
      </Card>
    );
  }
  const test = query.data;
  const myAttempts = (history.data?.items ?? []).filter(
    (a) => (a.practice_test_id ?? a.test_id) === testId,
  );
  return (
    <div>
      <Link href="/practice-tests" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to practice tests
      </Link>
      <PageHeader title={test.title}
        subtitle="Internal practice test — not an official RTO exam."
        action={isStaff ? (
          <Button variant="secondary" onClick={() => setEditOpen(true)}><Pencil className="h-4 w-4" /> Edit test</Button>
        ) : undefined} />
      <InternalPracticeNote className="mb-6" />
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Test details">
          {test.description ? <p className="mb-3 text-sm text-slate-600">{test.description}</p> : null}
          <dl className="divide-y divide-slate-100">
            <DetailRow label="Duration" value={<span className="inline-flex items-center gap-1"><Clock className="h-4 w-4 text-slate-400" aria-hidden /> {test.duration_minutes} minutes</span>} />
            <DetailRow label="Questions" value={<span className="inline-flex items-center gap-1"><ListChecks className="h-4 w-4 text-slate-400" aria-hidden /> {test.question_count}{test.available_questions != null ? ` (${test.available_questions} available)` : ""}</span>} />
            <DetailRow label="Pass mark" value={<span className="inline-flex items-center gap-1"><Target className="h-4 w-4 text-slate-400" aria-hidden /> {formatPercent(test.passing_percentage)}</span>} />
            <DetailRow label="Difficulty" value={test.difficulty_level ? labelize(test.difficulty_level) : "Any"} />
            <DetailRow label="Categories" value={test.category_ids?.length
              ? test.category_ids.map((id) => categories.data?.find((c) => c.id === id)?.name ?? id).join(", ")
              : "All categories"} />
            <DetailRow label="Explanations" value={test.show_explanations ? "Shown after submitting" : "Not shown"} />
            <DetailRow label="Status" value={test.is_active ? "Active" : "Inactive"} />
          </dl>
          {startError ? (
            <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{startError}</div>
          ) : null}
          <div className="mt-5">
            {isLearner ? (
              <Button loading={starting} onClick={() => void start()} disabled={!test.is_active}>
                <Play className="h-4 w-4" /> Start practice test
              </Button>
            ) : (
              <p className="text-sm text-slate-500">
                Only learners can start a practice attempt. Staff can manage the test and question bank;
                instructors and guardians can view learner results from the training progress page.
              </p>
            )}
            {isLearner && !test.is_active ? (
              <p className="mt-2 text-sm text-slate-500">This test is inactive and cannot be started.</p>
            ) : null}
          </div>
        </SectionCard>

        <SectionCard title="My attempts">
          {!isLearner ? (
            <EmptyState title="Learner attempts"
              message="Attempt history is shown to the learner here, and to staff, instructors and guardians on the learner's training progress page." />
          ) : history.isLoading || history.isError ? (
            <QueryPlaceholder isLoading={history.isLoading} isError={history.isError}
              error={history.error} onRetry={() => history.refetch()} />
          ) : myAttempts.length === 0 ? (
            <EmptyState title="No attempts yet" message="Your attempts at this practice test will appear here." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {myAttempts.map((attempt, i) => (
                <li key={attempt.attempt_id ?? attempt.id ?? i} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">{formatPercent(attempt.score_percentage)}</p>
                    <p className="text-xs text-slate-500">
                      {attempt.submitted_at ? formatDateTime(attempt.submitted_at) : attempt.started_at ? formatDateTime(attempt.started_at) : ""}
                      {attempt.total_questions ? ` · ${attempt.correct_answers ?? 0}/${attempt.total_questions} correct` : ""}
                    </p>
                  </div>
                  {attempt.result_status ? <StatusPill status={attempt.result_status} /> : null}
                  {attempt.attempt_status ? <StatusPill status={attempt.attempt_status} /> : null}
                  {(attempt.attempt_id ?? attempt.id) && attempt.attempt_status !== "in_progress" ? (
                    <Link href={`/practice-tests/attempt/${attempt.attempt_id ?? attempt.id}`}
                      className="text-sm font-medium text-amber-700 hover:underline">View result</Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {isLearner && test.my_attempts != null && test.my_attempts > 0 ? (
            <p className="mt-3 text-sm text-slate-600">
              Best {formatPercent(test.my_best_score_percentage)} · latest {formatPercent(test.my_latest_score_percentage)}
            </p>
          ) : null}
        </SectionCard>
      </div>
      <Dialog open={editOpen} title="Edit practice test" onClose={() => setEditOpen(false)} wide>
        <PracticeTestForm initial={test} categories={categories.data ?? []}
          onDone={() => setEditOpen(false)} onCancel={() => setEditOpen(false)} />
      </Dialog>
    </div>
  );
}
