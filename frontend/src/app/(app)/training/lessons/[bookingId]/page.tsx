"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { trainingService } from "@/services/training";
import { formatDate, formatDateTime, labelize } from "@/utils/format";
import {
  Button, Card, DetailRow, EmptyState, PageHeader, Skeleton, StatusPill,
} from "@/components/ui/primitives";
import { Dialog } from "@/components/dialogs/dialog";
import { SkillAssessmentForm } from "@/features/training/skill-assessment-form";
import {
  AddRecommendationForm, FeedbackView, QueryPlaceholder, RatingDisplay,
  RecommendationList, ReportStatusPill, SectionCard, useTrainingRole,
} from "@/features/training/shared";

export default function LessonDetailPage() {
  const params = useParams<{ bookingId: string }>();
  const bookingId = params.bookingId;
  const { isStaff, isInstructor, canWriteTraining } = useTrainingRole();
  const [assessOpen, setAssessOpen] = useState(false);
  const [recommendOpen, setRecommendOpen] = useState(false);
  const query = useQuery({
    queryKey: ["lesson-detail", bookingId],
    queryFn: () => trainingService.lessonDetail(bookingId),
  });

  if (query.isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading lesson">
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
  const { lesson, feedback, skill_assessments, recommendations } = query.data;
  const completed = lesson.booking_status === "completed";

  return (
    <div>
      <Link href={`/training/learners/${lesson.learner_id}`}
        className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to {lesson.learner_name}&apos;s progress
      </Link>
      <PageHeader title={`Lesson ${lesson.booking_code}`}
        subtitle={`${formatDateTime(lesson.start_datetime)} · ${lesson.lesson_duration_minutes} minutes`}
        action={canWriteTraining ? (
          <div className="flex flex-wrap gap-2">
            {completed ? (
              <Link href={`/training/lessons/${bookingId}/feedback`}>
                <Button>{feedback ? <><Pencil className="h-4 w-4" /> Edit feedback</> : <><Plus className="h-4 w-4" /> Submit feedback</>}</Button>
              </Link>
            ) : null}
            <Button variant="secondary" onClick={() => setAssessOpen(true)}>Assess skills</Button>
            <Button variant="secondary" onClick={() => setRecommendOpen(true)}>Add recommendation</Button>
          </div>
        ) : undefined} />
      <div className="mb-6 flex flex-wrap gap-2">
        <StatusPill status={lesson.booking_status} />
        <ReportStatusPill status={lesson.report_status} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Lesson details">
          <dl className="divide-y divide-slate-100">
            <DetailRow label="Learner" value={
              <Link href={`/training/learners/${lesson.learner_id}`} className="font-medium text-amber-700 hover:underline">{lesson.learner_name}</Link>
            } />
            <DetailRow label="Instructor" value={lesson.instructor_name} />
            <DetailRow label="Course" value={lesson.course_name} />
            <DetailRow label="Vehicle" value={lesson.vehicle_registration} />
            <DetailRow label="Starts" value={formatDateTime(lesson.start_datetime)} />
            <DetailRow label="Ends" value={formatDateTime(lesson.end_datetime)} />
            <DetailRow label="Duration" value={`${lesson.lesson_duration_minutes} minutes`} />
            <DetailRow label="Lesson type" value={labelize(lesson.lesson_type)} />
          </dl>
        </SectionCard>

        <SectionCard title="Instructor feedback"
          action={canWriteTraining && completed ? (
            <Link href={`/training/lessons/${bookingId}/feedback`}
              className="text-sm font-medium text-amber-700 hover:underline">
              {feedback ? "Edit report" : "Write report"}
            </Link>
          ) : undefined}>
          {feedback ? (
            <FeedbackView feedback={feedback} showPrivateNotes={isStaff || isInstructor} />
          ) : (
            <EmptyState title={completed ? "Report pending" : "No feedback yet"}
              message={completed
                ? "The instructor has not submitted a report for this lesson yet."
                : "Feedback is recorded after the lesson is completed."} />
          )}
        </SectionCard>

        <SectionCard title="Skill assessments for this lesson"
          action={canWriteTraining ? (
            <button type="button" onClick={() => setAssessOpen(true)}
              className="text-sm font-medium text-amber-700 hover:underline">Assess skills</button>
          ) : undefined}>
          {skill_assessments.length === 0 ? (
            <EmptyState title="No skill assessments" message="Skills assessed during this lesson will appear here." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {skill_assessments.map((assessment) => (
                <li key={assessment.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">{assessment.skill_name ?? "Skill"}</p>
                    <p className="text-xs text-slate-500">
                      {formatDate(assessment.assessment_date)}
                      {assessment.instructor_name ? ` · ${assessment.instructor_name}` : ""}
                      {assessment.observation ? ` · ${assessment.observation}` : ""}
                    </p>
                  </div>
                  <RatingDisplay rating={assessment.rating}
                    label={`Rating for ${assessment.skill_name ?? "skill"}`} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Recommendations">
          <RecommendationList learnerId={lesson.learner_id}
            recommendations={recommendations} canManage={canWriteTraining} />
        </SectionCard>
      </div>

      <Dialog open={assessOpen} title="Assess skills" onClose={() => setAssessOpen(false)} wide>
        <SkillAssessmentForm learnerId={lesson.learner_id} bookingId={bookingId}
          enrollmentId={lesson.enrollment_id}
          onDone={() => setAssessOpen(false)} onCancel={() => setAssessOpen(false)} />
      </Dialog>
      <Dialog open={recommendOpen} title="Add recommendation" onClose={() => setRecommendOpen(false)}>
        <AddRecommendationForm learnerId={lesson.learner_id} bookingId={bookingId}
          feedbackId={feedback?.id ?? null} onDone={() => setRecommendOpen(false)} />
      </Dialog>
    </div>
  );
}
