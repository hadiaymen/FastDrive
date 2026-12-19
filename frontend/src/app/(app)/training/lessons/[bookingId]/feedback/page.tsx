"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { trainingService } from "@/services/training";
import { Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/primitives";
import { FeedbackForm } from "@/features/training/feedback-form";
import { QueryPlaceholder, useTrainingRole } from "@/features/training/shared";

export default function LessonFeedbackPage() {
  const params = useParams<{ bookingId: string }>();
  const bookingId = params.bookingId;
  const router = useRouter();
  const { canWriteTraining } = useTrainingRole();
  const query = useQuery({
    queryKey: ["lesson-detail", bookingId],
    queryFn: () => trainingService.lessonDetail(bookingId),
  });

  if (query.isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading lesson feedback">
        <Skeleton className="h-9 w-64" /><Skeleton className="h-96 w-full" />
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
  const { lesson, feedback } = query.data;
  return (
    <div>
      <Link href={`/training/lessons/${bookingId}`}
        className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to lesson
      </Link>
      <PageHeader title={feedback ? "Edit lesson feedback" : "Lesson feedback"}
        subtitle={`Report for ${lesson.learner_name} · lesson ${lesson.booking_code}`} />
      <Card className="p-5">
        {!canWriteTraining ? (
          <EmptyState title="Feedback is written by the instructor"
            message="Learners and guardians can read submitted reports from the lesson page." />
        ) : lesson.booking_status !== "completed" ? (
          <EmptyState title="Lesson not completed yet"
            message="Feedback can be recorded once the lesson is marked completed." />
        ) : (
          <FeedbackForm bookingId={bookingId} lesson={lesson} existing={feedback}
            onDone={() => router.push(`/training/lessons/${bookingId}`)}
            onCancel={() => router.push(`/training/lessons/${bookingId}`)} />
        )}
      </Card>
    </div>
  );
}
