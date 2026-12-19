import type { Paginated, VehicleType } from "./index";

export type LessonOutcome = "excellent" | "good" | "satisfactory" | "needs_improvement" | "unsatisfactory";
export type FeedbackRecommendation =
  | "continue_planned" | "repeat_skill" | "practise_specific"
  | "additional_practice" | "review_theory" | "consider_readiness";
export type ReportStatus = "draft" | "submitted";
/** Lesson-history report status: pending = completed, no feedback yet. */
export type HistoryReportStatus = "pending" | "draft" | "submitted" | "corrected";
export type RecommendationPriority = "low" | "medium" | "high";
export type RecommendationReviewStatus = "pending" | "reviewed" | "completed";
export type DifficultyLevel = "beginner" | "intermediate" | "advanced";
export type AttemptStatus = "in_progress" | "submitted" | "expired";
export type TestResultStatus = "passed" | "failed";
export type ReadinessStatus =
  | "not_evaluated" | "training_in_progress" | "needs_more_practice"
  | "almost_ready" | "recommended_for_test";
export type GuardianAccessStatus = "pending" | "approved" | "revoked";
export type SkillTrend = "improved" | "declined" | "unchanged" | "new" | "not_assessed";

export const LESSON_OUTCOMES: LessonOutcome[] = ["excellent", "good", "satisfactory", "needs_improvement", "unsatisfactory"];
export const FEEDBACK_RECOMMENDATIONS: FeedbackRecommendation[] = [
  "continue_planned", "repeat_skill", "practise_specific", "additional_practice", "review_theory", "consider_readiness",
];
export const READINESS_STATUSES: ReadinessStatus[] = [
  "not_evaluated", "training_in_progress", "needs_more_practice", "almost_ready", "recommended_for_test",
];
export const DIFFICULTY_LEVELS: DifficultyLevel[] = ["beginner", "intermediate", "advanced"];

export interface LessonHistoryItem {
  booking_id: string; booking_code: string; learner_id: string; learner_name: string;
  instructor_id: string; instructor_name: string;
  vehicle_id: string | null; vehicle_registration: string | null;
  course_id: string | null; course_name: string | null; enrollment_id: string | null;
  start_datetime: string; end_datetime: string; lesson_duration_minutes: number;
  lesson_type: string; booking_status: string;
  report_status: HistoryReportStatus | null; feedback_id: string | null;
}
export interface LessonHistorySummary {
  total_completed: number; latest_completed_at: string | null;
  reports_submitted: number; reports_pending: number;
}
export interface LessonHistoryResponse extends Paginated<LessonHistoryItem> {
  summary?: LessonHistorySummary;
}

export interface LessonFeedback {
  id: string; booking_id: string; learner_id: string; instructor_id: string;
  enrollment_id: string | null;
  lesson_objective: string | null; skills_practised: string[];
  strengths: string | null; improvement_areas: string | null;
  observed_difficulties: string | null; instructor_comments: string | null;
  /** Stripped (absent/null) in learner & guardian payloads. */
  instructor_private_notes?: string | null;
  next_steps: string | null;
  lesson_outcome: LessonOutcome | null; recommendation: FeedbackRecommendation | null;
  report_status: ReportStatus; is_corrected: boolean; revision_count: number;
  submitted_at: string | null; created_by: string | null; updated_by: string | null;
  created_at: string; updated_at: string;
  learner_name?: string | null; instructor_name?: string | null;
  booking_code?: string | null; lesson_date?: string | null;
  course_name?: string | null; vehicle_registration?: string | null;
}
export interface FeedbackSummary {
  id: string; booking_id?: string; learner_id?: string; learner_name?: string | null;
  instructor_id?: string; instructor_name?: string | null; booking_code?: string | null;
  lesson_date?: string | null; course_name?: string | null;
  lesson_outcome?: LessonOutcome | null; recommendation?: FeedbackRecommendation | null;
  report_status?: ReportStatus; is_corrected?: boolean;
  submitted_at?: string | null; created_at?: string;
  strengths?: string | null; improvement_areas?: string | null;
  instructor_comments?: string | null; next_steps?: string | null;
  [key: string]: unknown;
}
export interface FeedbackPayload {
  lesson_objective?: string | null; skills_practised?: string[];
  strengths?: string | null; improvement_areas?: string | null;
  observed_difficulties?: string | null; instructor_comments?: string | null;
  instructor_private_notes?: string | null; next_steps?: string | null;
  lesson_outcome?: LessonOutcome | null; recommendation?: FeedbackRecommendation | null;
  report_status: ReportStatus;
}

export interface DrivingSkill {
  id: string; category_id?: string; name: string; description: string | null;
  is_essential: boolean; is_active: boolean; display_order: number;
  created_at?: string; updated_at?: string;
}
export interface SkillCategory {
  id: string; name: string; description: string | null;
  vehicle_type: VehicleType | null; course_id: string | null;
  is_active: boolean; display_order: number;
  skills: DrivingSkill[]; created_at?: string; updated_at?: string;
}
export interface LearnerSkill extends DrivingSkill {
  current_rating: number | null; current_observation: string | null;
  last_assessed_at: string | null; last_instructor_name: string | null;
  assessment_count: number; previous_rating: number | null; trend: SkillTrend;
}
export interface LearnerSkillCategory extends Omit<SkillCategory, "skills"> { skills: LearnerSkill[]; }
export interface LearnerSkillsResponse {
  vehicle_type: VehicleType | null; categories: LearnerSkillCategory[];
  summary: {
    applicable_skills: number; assessed_skills: number; competent_skills: number;
    requiring_improvement: number; not_assessed: number;
  };
}
export interface SkillAssessment {
  id: string; learner_id: string; enrollment_id: string | null; booking_id: string | null;
  instructor_id: string; driving_skill_id: string;
  rating: number | null; observation: string | null; assessment_date: string;
  created_by?: string | null; created_at?: string;
  skill_name?: string | null; instructor_name?: string | null; learner_name?: string | null;
}
export interface SkillAssessmentInput { driving_skill_id: string; rating: number | null; observation?: string | null; }

export interface TrainingRecommendation {
  id: string; learner_id: string; enrollment_id: string | null;
  instructor_id: string | null; driving_skill_id: string | null;
  related_feedback_id: string | null; recommendation_text: string;
  priority: RecommendationPriority; review_status: RecommendationReviewStatus;
  reviewed_at: string | null; reviewed_by: string | null;
  created_by: string | null; created_at: string; updated_at: string;
  instructor_name?: string | null; skill_name?: string | null; learner_name?: string | null;
}

export interface LearnerProgress {
  learner: { id: string; learner_code: string; full_name: string; status: string };
  course: { id: string; name: string; vehicle_type: VehicleType | null } | null;
  enrollment: {
    id: string; status: string; total_lessons: number; completed_lessons: number;
    upcoming_lessons: number; remaining_lessons: number; cancelled_lessons: number;
    no_show_lessons: number; extra_lessons: number;
    lesson_completion_percentage: number; basis: string;
  } | null;
  skills: {
    applicable: number; assessed: number; competent: number;
    requiring_improvement: number; not_assessed: number;
    skill_progress_percentage: number; average_current_rating: number | null; basis: string;
  };
  theory: {
    attempts: number; highest_score_percentage: number | null;
    latest_score_percentage: number | null; average_score_percentage: number | null;
    latest_attempt_at: string | null; basis: string;
  };
  readiness: {
    status: ReadinessStatus; assessed_at?: string | null;
    instructor_name?: string | null; remarks?: string | null;
  };
  latest_feedback: FeedbackSummary | null;
  recommendations: TrainingRecommendation[];
  charts: {
    skill_trend: Array<{ date: string; average_rating: number }>;
    theory_trend: Array<{ date: string; score_percentage: number; test_title?: string | null }>;
    lesson_activity: Array<{ month: string; completed: number }>;
  };
}

export interface TheoryCategory {
  id: string; name: string; description: string | null;
  display_order: number; is_active: boolean; created_at?: string; updated_at?: string;
}
export interface TheoryAnswerOption {
  id?: string; option_id?: string; option_text: string;
  is_correct?: boolean; display_order?: number;
}
export interface TheoryQuestion {
  id: string; category_id: string; category_name?: string | null;
  question_text: string; question_image_url: string | null;
  difficulty_level: DifficultyLevel; explanation: string | null;
  is_active: boolean; options: TheoryAnswerOption[];
  created_at?: string; updated_at?: string;
}
export interface PracticeTest {
  id: string; title: string; description: string | null;
  duration_minutes: number; question_count: number; passing_percentage: number;
  difficulty_level: DifficultyLevel | null; category_ids: string[];
  randomize_questions: boolean; show_explanations: boolean; is_active: boolean;
  created_by?: string | null; created_at?: string; updated_at?: string;
  available_questions?: number | null; my_attempts?: number | null;
  my_best_score_percentage?: number | null; my_latest_score_percentage?: number | null;
}
export interface AttemptQuestion {
  question_id: string; question_text: string; question_image_url: string | null;
  category_name: string | null; display_order: number;
  options: Array<{ option_id: string; option_text: string }>;
}
export interface StartAttemptResponse {
  attempt_id: string;
  test: { id: string; title: string; duration_minutes: number; passing_percentage: number; question_count: number };
  started_at: string; expires_at: string; questions: AttemptQuestion[];
}
export interface CategoryPerformance { category_name: string; total: number; correct: number; }
export interface AttemptReviewItem {
  question_id: string; question_text: string; category_name: string | null;
  selected_option_id: string | null; correct_option_id: string | null;
  is_correct: boolean | null; explanation: string | null;
  options: Array<{ option_id?: string; id?: string; option_text: string; is_correct?: boolean }>;
}
export interface AttemptResult {
  attempt_id: string; test_id: string; test_title: string; learner_id: string;
  started_at: string; submitted_at: string | null; time_taken_seconds: number | null;
  total_questions: number; correct_answers: number; incorrect_answers: number;
  unanswered_questions: number; score_percentage: number | null;
  passing_percentage: number; result_status: TestResultStatus | null;
  attempt_status: AttemptStatus; category_performance: CategoryPerformance[];
  review?: AttemptReviewItem[] | null;
}
export interface AttemptSummary {
  id?: string; attempt_id?: string; practice_test_id?: string; test_id?: string;
  test_title?: string | null; learner_id?: string; learner_name?: string | null;
  started_at?: string | null; submitted_at?: string | null; expires_at?: string | null;
  time_taken_seconds?: number | null; total_questions?: number;
  correct_answers?: number; incorrect_answers?: number; unanswered_questions?: number;
  score_percentage?: number | null; passing_percentage?: number | null;
  result_status?: TestResultStatus | null; attempt_status?: AttemptStatus;
  [key: string]: unknown;
}
export interface PracticeTestHistory extends Paginated<AttemptSummary> {
  summary: {
    attempts: number; highest: number | null; latest: number | null;
    average: number | null; category_performance: CategoryPerformance[];
  };
}

export interface ReadinessAssessment {
  id: string; learner_id: string; enrollment_id: string | null; instructor_id: string;
  assessment_date: string; practical_training_status: string | null;
  skill_assessment_summary: string | null; theory_performance_summary: string | null;
  safety_observations: string | null; additional_practice_requirements: string | null;
  readiness_status: ReadinessStatus; instructor_remarks: string | null;
  created_by?: string | null; created_at?: string;
  instructor_name?: string | null; learner_name?: string | null;
}
export interface ReadinessResponse {
  current: ReadinessAssessment | null; history: ReadinessAssessment[];
  criteria: {
    lessons_completed: number; lessons_total: number;
    essential_skills_total: number; essential_skills_competent: number;
    essential_skills_not_assessed: string[]; skills_requiring_improvement: string[];
    theory_attempts: number; theory_best_score_percentage: number | null;
    theory_latest_score_percentage: number | null;
  };
}
export interface ReadinessPendingLearner {
  learner_id: string; learner_name?: string | null; full_name?: string | null;
  learner_code?: string | null; course_name?: string | null;
  completed_lessons?: number | null; readiness_status?: ReadinessStatus | null;
  latest_readiness_status?: ReadinessStatus | null;
  [key: string]: unknown;
}

export interface TrainingDashboard {
  active_learners_in_training: number; completed_lessons_total: number;
  pending_reports: number; learners_requiring_improvement: number;
  pending_skill_assessments: number; learners_awaiting_readiness: number;
  recent_theory_attempts: AttemptSummary[]; recent_feedback: FeedbackSummary[];
}
export interface InstructorLearner {
  learner_id: string; learner_code: string; full_name: string;
  course_name: string | null; completed_lessons: number; remaining_lessons: number | null;
  latest_lesson_at: string | null; latest_feedback_at: string | null;
  skills_requiring_attention_count: number;
  latest_theory_score_percentage: number | null; readiness_status: ReadinessStatus | null;
}
export interface InstructorDashboard {
  assigned_learners_count: number; completed_lessons_count: number;
  pending_reports_count: number; pending_feedback: LessonHistoryItem[];
  learners_requiring_attention: Array<{ learner_id: string; learner_name: string; reason: string }>;
  recent_reports: FeedbackSummary[];
}
export interface LessonDetail {
  lesson: LessonHistoryItem; feedback: LessonFeedback | null;
  skill_assessments: SkillAssessment[]; recommendations: TrainingRecommendation[];
}

export interface GuardianAccessRequest {
  id: string; learner_id: string; guardian_user_id: string;
  relationship: string | null; access_status: GuardianAccessStatus;
  requested_by?: string | null; approved_by?: string | null;
  approved_at: string | null; revoked_at: string | null;
  created_at?: string; updated_at?: string;
  learner_name?: string | null; learner_code?: string | null;
  guardian_name?: string | null; guardian_email?: string | null;
}
export interface GuardianLearnerLink {
  learner_id: string; learner_code: string; full_name: string;
  relationship: string | null; approved_at: string | null;
  guardian_user_id?: string; guardian_name?: string | null; guardian_email?: string | null;
  [key: string]: unknown;
}
export interface GuardianAccount {
  id: string; email: string; full_name: string; role: string;
  is_active?: boolean; created_at?: string; updated_at?: string;
}
