"use client";
import React, { useId, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Info, Minus, Plus, Sparkles, Star } from "lucide-react";
import { instructorService } from "@/services/scheduling";
import { trainingService } from "@/services/training";
import { useAuthStore, isAdminRole } from "@/stores/auth";
import { toast } from "@/stores/toast";
import { formatDate, formatDateTime, getApiError, labelize } from "@/utils/format";
import {
  Button, Card, DetailRow, EmptyState, ErrorState, Select, Skeleton, StatusPill, Textarea, cn,
} from "@/components/ui/primitives";
import { FormError, FormField } from "@/components/forms/fields";
import type {
  HistoryReportStatus, LessonFeedback, LessonHistoryItem, SkillTrend, TrainingRecommendation,
} from "@/types/training";

export function useTrainingRole() {
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  return {
    user, role,
    isStaff: isAdminRole(role),
    isInstructor: role === "instructor",
    isLearner: role === "learner",
    isGuardian: role === "guardian",
    /** Instructor or staff/owner: may write feedback, assessments, readiness, recommendations. */
    canWriteTraining: isAdminRole(role) || role === "instructor",
  };
}

export function useInvalidateTraining() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [["training-dashboard"], ["instructor-dashboard"], ["instructor-learners"],
      ["learner-progress"], ["learner-skills"], ["lesson-history"], ["lesson-detail"],
      ["learner-feedback"], ["pending-feedback"], ["learner-recommendations"],
      ["learner-readiness"], ["readiness-pending"], ["skill-categories"], ["practice-tests"],
      ["practice-test"], ["practice-test-history"], ["guardian-access"], ["guardian-learners"]]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

/** sessionStorage key holding a practice-test start payload + answers. */
export function attemptStorageKey(attemptId: string): string {
  return `fastdrive-attempt-${attemptId}`;
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${Number(value.toFixed(1))}%`;
}
export function formatRating(value: number | null | undefined): string {
  if (value === null || value === undefined) return "Not assessed";
  return `${Number(value.toFixed(1))} / 5`;
}

export function InternalPracticeNote({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900", className)}>
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>Internal practice test by FirstGear Driving School — this is <strong>not an official RTO exam</strong> and does not replace the official licensing test.</span>
    </p>
  );
}
export function ReadinessNote({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900", className)}>
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>Readiness is an <strong>internal school assessment</strong> by the instructor. It is not an RTO decision and does not guarantee a test result.</span>
    </p>
  );
}

export function SectionCard({ title, subtitle, action, children, className }: {
  title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <Card className={cn("p-5", className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export function StatCard({ label, value, hint, href }: {
  label: string; value: React.ReactNode; hint?: string; href?: string;
}) {
  const body = (
    <Card className={cn("p-5", href ? "transition hover:border-amber-300" : undefined)}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-400">{hint}</p> : null}
    </Card>
  );
  return href ? <Link href={href} className="block min-w-0">{body}</Link> : body;
}

export function QueryPlaceholder({ isLoading, isError, error, onRetry, rows = 4 }: {
  isLoading: boolean; isError: boolean; error: unknown; onRetry: () => void; rows?: number;
}) {
  if (isLoading) {
    return (
      <div role="status" aria-label="Loading" className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
      </div>
    );
  }
  if (isError) return <ErrorState message={getApiError(error).detail} onRetry={onRetry} />;
  return null;
}

export function ReportStatusPill({ status }: { status: HistoryReportStatus | null }) {
  if (!status) return <span className="text-xs text-slate-400">—</span>;
  const label = status === "pending" ? "Report pending" : status === "corrected" ? "Corrected" : labelize(status);
  return (
    <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
      status === "pending" ? "bg-amber-100 text-amber-800"
        : status === "draft" ? "bg-slate-200 text-slate-700"
        : status === "corrected" ? "bg-violet-100 text-violet-800"
        : "bg-emerald-100 text-emerald-800")}>
      {label}
    </span>
  );
}

export function RatingDisplay({ rating, label }: { rating: number | null; label?: string }) {
  if (rating === null || rating === undefined) {
    return <span className="text-sm text-slate-400">Not assessed</span>;
  }
  return (
    <span className="inline-flex items-center gap-1" aria-label={label ?? `Rating ${rating} out of 5`}>
      <span className="flex" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} className={cn("h-4 w-4", n <= rating ? "fill-amber-400 text-amber-400" : "text-slate-300")} />
        ))}
      </span>
      <span className="text-sm font-medium text-slate-800">{rating}/5</span>
    </span>
  );
}

export function TrendBadge({ trend }: { trend: SkillTrend }) {
  const config: Record<SkillTrend, { icon: React.ReactNode; text: string; cls: string }> = {
    improved: { icon: <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />, text: "Improved", cls: "bg-emerald-100 text-emerald-800" },
    declined: { icon: <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />, text: "Declined", cls: "bg-red-100 text-red-700" },
    unchanged: { icon: <Minus className="h-3.5 w-3.5" aria-hidden />, text: "Unchanged", cls: "bg-slate-100 text-slate-600" },
    new: { icon: <Sparkles className="h-3.5 w-3.5" aria-hidden />, text: "New", cls: "bg-sky-100 text-sky-800" },
    not_assessed: { icon: <ArrowRight className="h-3.5 w-3.5" aria-hidden />, text: "Not assessed", cls: "bg-slate-100 text-slate-500" },
  };
  const c = config[trend] ?? config.not_assessed;
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", c.cls)}>{c.icon}{c.text}</span>;
}

/** Instructor picker used when staff record assessments/readiness on an instructor's behalf. */
export function InstructorSelect({ value, onChange, id = "instructor_id", required }: {
  value: string; onChange: (v: string) => void; id?: string; required?: boolean;
}) {
  const query = useQuery({
    queryKey: ["instructors", { page: 1, page_size: 100 }],
    queryFn: () => instructorService.list({ page: 1, page_size: 100 }),
  });
  return (
    <FormField label="Instructor" htmlFor={id} required={required}
      hint="Staff record this on behalf of the selected instructor.">
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{query.isLoading ? "Loading instructors…" : "Select instructor"}</option>
        {(query.data?.items ?? []).filter((i) => i.is_active).map((i) => (
          <option key={i.id} value={i.id}>{i.full_name}</option>
        ))}
      </Select>
    </FormField>
  );
}

export function LessonHistoryList({ items, showLearner }: { items: LessonHistoryItem[]; showLearner?: boolean }) {
  if (items.length === 0) {
    return <EmptyState title="No lessons found" message="Lessons will appear here once they are scheduled." />;
  }
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((item) => (
        <li key={item.booking_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
          <div className="min-w-0 flex-1">
            <Link href={`/training/lessons/${item.booking_id}`} className="font-medium text-slate-900 hover:underline">
              {item.booking_code}
              {showLearner ? <span className="font-normal text-slate-600"> · {item.learner_name}</span> : null}
            </Link>
            <p className="text-xs text-slate-500">
              {formatDateTime(item.start_datetime)} · {item.lesson_duration_minutes} min · {labelize(item.lesson_type)}
              {item.course_name ? ` · ${item.course_name}` : ""}
              {item.instructor_name ? ` · ${item.instructor_name}` : ""}
              {item.vehicle_registration ? ` · ${item.vehicle_registration}` : ""}
            </p>
          </div>
          <StatusPill status={item.booking_status} />
          <ReportStatusPill status={item.report_status} />
          <Link href={`/training/lessons/${item.booking_id}`}
            className="text-sm font-medium text-amber-700 hover:underline">Open lesson</Link>
        </li>
      ))}
    </ul>
  );
}

export function FeedbackView({ feedback, showPrivateNotes }: {
  feedback: LessonFeedback; showPrivateNotes: boolean;
}) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <StatusPill status={feedback.report_status} />
        {feedback.is_corrected ? <StatusPill status="corrected" /> : null}
        {feedback.lesson_outcome ? <StatusPill status={feedback.lesson_outcome} /> : null}
        {feedback.recommendation ? <StatusPill status={feedback.recommendation} /> : null}
        {feedback.submitted_at ? (
          <span className="text-xs text-slate-400">Submitted {formatDateTime(feedback.submitted_at)}</span>
        ) : null}
        {feedback.revision_count > 0 ? (
          <span className="text-xs text-slate-400">{feedback.revision_count} correction{feedback.revision_count === 1 ? "" : "s"}</span>
        ) : null}
      </div>
      <dl className="divide-y divide-slate-100">
        <DetailRow label="Lesson objective" value={feedback.lesson_objective} />
        <DetailRow label="Skills practised" value={feedback.skills_practised?.length ? feedback.skills_practised.join(", ") : null} />
        <DetailRow label="Strengths" value={feedback.strengths} />
        <DetailRow label="Areas to improve" value={feedback.improvement_areas} />
        <DetailRow label="Observed difficulties" value={feedback.observed_difficulties} />
        <DetailRow label="Instructor comments" value={feedback.instructor_comments} />
        <DetailRow label="Next steps" value={feedback.next_steps} />
        {showPrivateNotes ? (
          <DetailRow label="Private notes (staff/instructor only)" value={feedback.instructor_private_notes} />
        ) : null}
      </dl>
    </div>
  );
}

export function RecommendationList({ learnerId, recommendations, canManage }: {
  learnerId: string; recommendations: TrainingRecommendation[]; canManage: boolean;
}) {
  const invalidate = useInvalidateTraining();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const update = async (rec: TrainingRecommendation, reviewStatus: string) => {
    setBusyId(rec.id); setError(null);
    try {
      await trainingService.updateRecommendation(rec.id, { review_status: reviewStatus });
      toast.success("Recommendation updated.");
      invalidate();
    } catch (e) { setError(getApiError(e).detail); } finally { setBusyId(null); }
  };
  if (recommendations.length === 0) {
    return <EmptyState title="No recommendations" message="Instructor recommendations for this learner will appear here." />;
  }
  return (
    <div>
      {error ? <div className="mb-3"><FormError message={error} /></div> : null}
      <ul className="divide-y divide-slate-100">
        {recommendations.map((rec) => (
          <li key={rec.id} className="py-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={rec.priority} />
              <StatusPill status={rec.review_status} />
              <span className="text-xs text-slate-400">
                {formatDate(rec.created_at)}{rec.instructor_name ? ` · ${rec.instructor_name}` : ""}
                {rec.skill_name ? ` · ${rec.skill_name}` : ""}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-800">{rec.recommendation_text}</p>
            {canManage && rec.review_status !== "completed" ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {rec.review_status === "pending" ? (
                  <Button variant="secondary" loading={busyId === rec.id}
                    onClick={() => update(rec, "reviewed")}>Mark reviewed</Button>
                ) : null}
                <Button variant="secondary" loading={busyId === rec.id}
                  onClick={() => update(rec, "completed")}>Mark completed</Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <span className="sr-only">Recommendations for learner {learnerId}</span>
    </div>
  );
}

export function AddRecommendationForm({ learnerId, bookingId, feedbackId, onDone }: {
  learnerId: string; bookingId?: string; feedbackId?: string | null; onDone?: () => void;
}) {
  const invalidate = useInvalidateTraining();
  const uid = useId();
  const textId = `rec-text-${uid}`;
  const priorityId = `rec-priority-${uid}`;
  const [text, setText] = useState("");
  const [priority, setPriority] = useState("medium");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) { setError("Recommendation text is required."); return; }
    setSaving(true); setError(null);
    try {
      await trainingService.createRecommendation(learnerId, {
        recommendation_text: text.trim(), priority,
        ...(feedbackId ? { related_feedback_id: feedbackId } : {}),
      });
      toast.success("Recommendation added.");
      setText(""); invalidate(); onDone?.();
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };
  void bookingId;
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      {error ? <FormError message={error} /> : null}
      <FormField label="New recommendation" htmlFor={textId} required>
        <Textarea id={textId} rows={2} value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Practise parallel parking for 15 minutes each lesson" />
      </FormField>
      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Priority" htmlFor={priorityId}>
          <Select id={priorityId} value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
          </Select>
        </FormField>
        <Button type="submit" loading={saving}><Plus className="h-4 w-4" /> Add recommendation</Button>
      </div>
    </form>
  );
}
