"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import { practiceTestService } from "@/services/training";
import { getApiError } from "@/utils/format";
import {
  Button, Card, EmptyState, PageHeader, Skeleton, cn,
} from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/dialogs/dialog";
import { AttemptResultView } from "@/features/training/practice-test-forms";
import { InternalPracticeNote, QueryPlaceholder, attemptStorageKey } from "@/features/training/shared";
import type { AttemptResult, StartAttemptResponse } from "@/types/training";

interface StoredAttempt {
  payload: StartAttemptResponse;
  answers: Record<string, string | null>;
}

function readStored(attemptId: string): StoredAttempt | null {
  try {
    const raw = window.sessionStorage.getItem(attemptStorageKey(attemptId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAttempt;
    if (!parsed?.payload?.questions) return null;
    return { payload: parsed.payload, answers: parsed.answers ?? {} };
  } catch { return null; }
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export default function AttemptPage() {
  const params = useParams<{ attemptId: string }>();
  const attemptId = params.attemptId;
  const [stored, setStored] = useState<StoredAttempt | null | undefined>(undefined);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [current, setCurrent] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const hydrated = useRef(false);

  useEffect(() => {
    const found = readStored(attemptId);
    setStored(found);
    if (found) setAnswers(found.answers);
    hydrated.current = true;
  }, [attemptId]);

  // No stored start payload (refresh in a new tab, or viewing a finished
  // attempt): fall back to the result endpoint. In-progress attempts return
  // 409 there, which we surface as "cannot resume".
  const resultQuery = useQuery({
    queryKey: ["attempt-result", attemptId],
    queryFn: () => practiceTestService.result(attemptId),
    enabled: stored === null && !result,
    retry: false,
  });

  useEffect(() => {
    if (!stored || result) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [stored, result]);

  const persist = useCallback((next: Record<string, string | null>) => {
    if (!stored) return;
    try {
      window.sessionStorage.setItem(
        attemptStorageKey(attemptId),
        JSON.stringify({ payload: stored.payload, answers: next }),
      );
    } catch { /* storage full/unavailable: answers still held in state */ }
  }, [attemptId, stored]);

  const questions = useMemo(
    () => [...(stored?.payload.questions ?? [])].sort((a, b) => a.display_order - b.display_order),
    [stored],
  );
  const answeredCount = questions.filter((q) => answers[q.question_id]).length;
  const expiresAt = stored ? new Date(stored.payload.expires_at).getTime() : 0;
  const remainingMs = expiresAt - now;
  const expired = stored !== null && stored !== undefined && remainingMs <= 0;

  const choose = (questionId: string, optionId: string) => {
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: optionId };
      persist(next);
      return next;
    });
  };

  const submit = async () => {
    setSubmitting(true); setSubmitError(null);
    try {
      const submitted = await practiceTestService.submit(
        attemptId,
        questions.map((q) => ({
          question_id: q.question_id,
          selected_option_id: answers[q.question_id] ?? null,
        })),
      );
      try { window.sessionStorage.removeItem(attemptStorageKey(attemptId)); } catch { /* ignore */ }
      setResult(submitted);
      setConfirmOpen(false);
    } catch (err) {
      const info = getApiError(err);
      if (info.status === 409) {
        // Already submitted elsewhere: load the stored result instead.
        try {
          const existing = await practiceTestService.result(attemptId);
          try { window.sessionStorage.removeItem(attemptStorageKey(attemptId)); } catch { /* ignore */ }
          setResult(existing);
          setConfirmOpen(false);
        } catch { setSubmitError(info.detail); }
      } else {
        setSubmitError(info.detail);
      }
    } finally { setSubmitting(false); }
  };

  if (result) {
    return (
      <div>
        <PageHeader title="Practice test result" subtitle="Internal practice — not an official RTO exam." />
        <AttemptResultView result={result} />
      </div>
    );
  }

  if (stored === undefined) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading attempt">
        <Skeleton className="h-9 w-64" /><Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (stored === null) {
    if (resultQuery.isLoading) {
      return (
        <div className="space-y-4" role="status" aria-label="Loading attempt result">
          <Skeleton className="h-9 w-64" /><Skeleton className="h-64 w-full" />
        </div>
      );
    }
    if (resultQuery.data) {
      return (
        <div>
          <PageHeader title="Practice test result" subtitle="Internal practice — not an official RTO exam." />
          <AttemptResultView result={resultQuery.data} />
        </div>
      );
    }
    const info = getApiError(resultQuery.error);
    return (
      <div>
        <PageHeader title="Practice test attempt" />
        <InternalPracticeNote className="mb-6" />
        <Card>
          {info.status === 409 ? (
            <EmptyState title="This attempt cannot be resumed here"
              message="The questions for an in-progress attempt are kept in the tab where you started it. If that tab is closed, start a fresh attempt from the practice tests page."
              action={<Link href="/practice-tests"><Button>Back to practice tests</Button></Link>} />
          ) : (
            <QueryPlaceholder isLoading={false} isError error={resultQuery.error}
              onRetry={() => resultQuery.refetch()} />
          )}
        </Card>
      </div>
    );
  }

  const question = questions[current];
  return (
    <div>
      <PageHeader title={stored.payload.test.title}
        subtitle="Internal practice test — not an official RTO exam."
        action={
          <div className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold",
            expired ? "bg-red-100 text-red-800" : remainingMs < 60_000 ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-800")}
            role="timer" aria-label={expired ? "Time expired" : `Time remaining ${formatCountdown(remainingMs)}`}>
            <Clock className="h-4 w-4" aria-hidden />
            {expired ? "Time expired" : formatCountdown(remainingMs)}
          </div>
        } />
      <InternalPracticeNote className="mb-4" />
      {expired ? (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Your time is up. Submit now — the answers you have selected will still be scored.
        </div>
      ) : null}
      {submitError ? (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{submitError}</div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_240px]">
        <Card className="p-5">
          {question ? (
            <>
              <p className="text-sm text-slate-500">
                Question {current + 1} of {questions.length}
                {question.category_name ? ` · ${question.category_name}` : ""}
                {` · ${answeredCount} answered`}
              </p>
              <h2 className="mt-2 text-lg font-medium text-slate-900">{question.question_text}</h2>
              {question.question_image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={question.question_image_url} alt="Question illustration"
                  className="mt-3 max-h-64 w-auto max-w-full rounded-lg border border-slate-200" />
              ) : null}
              <fieldset className="mt-4 space-y-2">
                <legend className="sr-only">Answer options for question {current + 1}</legend>
                {question.options.map((option) => {
                  const selected = answers[question.question_id] === option.option_id;
                  return (
                    <label key={option.option_id}
                      className={cn("flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm transition",
                        selected ? "border-amber-500 bg-amber-50 font-medium text-slate-900"
                          : "border-slate-200 bg-white text-slate-700 hover:border-amber-300")}>
                      <input type="radio" name={`question-${question.question_id}`}
                        value={option.option_id} checked={selected}
                        onChange={() => choose(question.question_id, option.option_id)}
                        className="h-4 w-4 shrink-0 accent-amber-600" />
                      {option.option_text}
                    </label>
                  );
                })}
              </fieldset>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <Button variant="secondary" disabled={current === 0}
                  onClick={() => setCurrent((c) => Math.max(0, c - 1))}>
                  <ArrowLeft className="h-4 w-4" /> Previous
                </Button>
                {current < questions.length - 1 ? (
                  <Button variant="secondary" onClick={() => setCurrent((c) => Math.min(questions.length - 1, c + 1))}>
                    Next <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button onClick={() => setConfirmOpen(true)}>Review and submit</Button>
                )}
              </div>
            </>
          ) : (
            <EmptyState title="No questions in this attempt" />
          )}
        </Card>

        <Card className="h-fit p-5">
          <h2 className="mb-3 font-semibold text-slate-900">Questions</h2>
          <div className="flex flex-wrap gap-1.5" role="navigation" aria-label="Question navigation">
            {questions.map((q, index) => (
              <button key={q.question_id} type="button"
                aria-label={`Go to question ${index + 1}${answers[q.question_id] ? " (answered)" : " (unanswered)"}`}
                aria-current={index === current ? "true" : undefined}
                onClick={() => setCurrent(index)}
                className={cn("h-9 w-9 rounded-lg border text-sm font-medium transition",
                  index === current ? "border-slate-900 ring-2 ring-amber-400" : "border-slate-200",
                  answers[q.question_id] ? "bg-emerald-100 text-emerald-900" : "bg-white text-slate-600")}>
                {index + 1}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-slate-500">
            {answeredCount} of {questions.length} answered
            {answeredCount < questions.length ? ` · ${questions.length - answeredCount} unanswered` : ""}
          </p>
          <Button className="mt-4 w-full" onClick={() => setConfirmOpen(true)}>
            Submit practice test
          </Button>
        </Card>
      </div>

      <ConfirmDialog open={confirmOpen} title="Submit practice test?"
        message={`You have answered ${answeredCount} of ${questions.length} questions${answeredCount < questions.length ? ` — ${questions.length - answeredCount} will be marked unanswered` : ""}. You cannot change answers after submitting. This is an internal practice test, not an official RTO exam.`}
        confirmLabel="Submit answers" loading={submitting}
        onConfirm={() => void submit()} onClose={() => setConfirmOpen(false)} />
    </div>
  );
}
