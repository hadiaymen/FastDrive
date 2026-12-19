"""V3 training input schemas (responses are contract dicts from services)."""
import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.models.enums import (
    DifficultyLevel, FeedbackRecommendation, LessonOutcome,
    ReadinessStatus, RecommendationPriority, RecommendationReviewStatus,
    ReportStatus, VehicleType,
)
from app.schemas.common import EmailAddress


class FeedbackCreate(BaseModel):
    """Create lesson feedback (draft or submitted)."""

    lesson_objective: str | None = None
    skills_practised: list[str] = Field(default_factory=list)
    strengths: str | None = None
    improvement_areas: str | None = None
    observed_difficulties: str | None = None
    instructor_comments: str | None = None
    instructor_private_notes: str | None = None
    next_steps: str | None = None
    lesson_outcome: LessonOutcome | None = None
    recommendation: FeedbackRecommendation | None = None
    report_status: ReportStatus = ReportStatus.draft


class FeedbackUpdate(BaseModel):
    """Patch feedback; editing a submitted report is a correction."""

    lesson_objective: str | None = None
    skills_practised: list[str] | None = None
    strengths: str | None = None
    improvement_areas: str | None = None
    observed_difficulties: str | None = None
    instructor_comments: str | None = None
    instructor_private_notes: str | None = None
    next_steps: str | None = None
    lesson_outcome: LessonOutcome | None = None
    recommendation: FeedbackRecommendation | None = None
    report_status: ReportStatus | None = None


class SkillCategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str | None = None
    vehicle_type: VehicleType | None = None
    course_id: uuid.UUID | None = None
    is_active: bool = True
    display_order: int = 0


class SkillCategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    vehicle_type: VehicleType | None = None
    course_id: uuid.UUID | None = None
    is_active: bool | None = None
    display_order: int | None = None


class DrivingSkillCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str | None = None
    is_essential: bool = False
    is_active: bool = True
    display_order: int = 0


class DrivingSkillUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    is_essential: bool | None = None
    is_active: bool | None = None
    display_order: int | None = None
    category_id: uuid.UUID | None = None


class SkillAssessmentItem(BaseModel):
    driving_skill_id: uuid.UUID
    # 1..5, or null = explicitly Not Assessed. Out-of-range -> 422.
    rating: int | None = Field(default=None, ge=1, le=5)
    observation: str | None = None


class SkillAssessmentsCreate(BaseModel):
    learner_id: uuid.UUID
    enrollment_id: uuid.UUID | None = None
    booking_id: uuid.UUID | None = None
    # Required when staff/owner submit on an instructor's behalf.
    instructor_id: uuid.UUID | None = None
    assessment_date: datetime | None = None
    assessments: list[SkillAssessmentItem] = Field(min_length=1)


class RecommendationCreate(BaseModel):
    recommendation_text: str = Field(min_length=1)
    priority: RecommendationPriority = RecommendationPriority.medium
    enrollment_id: uuid.UUID | None = None
    instructor_id: uuid.UUID | None = None
    driving_skill_id: uuid.UUID | None = None
    related_feedback_id: uuid.UUID | None = None


class RecommendationUpdate(BaseModel):
    recommendation_text: str | None = Field(default=None, min_length=1)
    priority: RecommendationPriority | None = None
    review_status: RecommendationReviewStatus | None = None


class TheoryCategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str | None = None
    display_order: int = 0
    is_active: bool = True


class TheoryCategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    display_order: int | None = None
    is_active: bool | None = None


class TheoryOptionIn(BaseModel):
    option_text: str = Field(min_length=1)
    is_correct: bool = False


class TheoryQuestionCreate(BaseModel):
    category_id: uuid.UUID
    question_text: str = Field(min_length=1)
    question_image_url: str | None = None
    difficulty_level: DifficultyLevel = DifficultyLevel.beginner
    explanation: str | None = None
    is_active: bool = True
    options: list[TheoryOptionIn] = Field(min_length=2)


class TheoryQuestionUpdate(BaseModel):
    category_id: uuid.UUID | None = None
    question_text: str | None = Field(default=None, min_length=1)
    question_image_url: str | None = None
    difficulty_level: DifficultyLevel | None = None
    explanation: str | None = None
    is_active: bool | None = None
    options: list[TheoryOptionIn] | None = None


class PracticeTestCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    duration_minutes: int = Field(gt=0, le=600)
    question_count: int = Field(gt=0, le=500)
    passing_percentage: int = Field(ge=0, le=100)
    difficulty_level: DifficultyLevel | None = None
    category_ids: list[uuid.UUID] = Field(default_factory=list)
    randomize_questions: bool = True
    show_explanations: bool = True
    is_active: bool = True


class PracticeTestUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    duration_minutes: int | None = Field(default=None, gt=0, le=600)
    question_count: int | None = Field(default=None, gt=0, le=500)
    passing_percentage: int | None = Field(default=None, ge=0, le=100)
    difficulty_level: DifficultyLevel | None = None
    category_ids: list[uuid.UUID] | None = None
    randomize_questions: bool | None = None
    show_explanations: bool | None = None
    is_active: bool | None = None


class AttemptAnswer(BaseModel):
    question_id: uuid.UUID
    selected_option_id: uuid.UUID | None = None


class AttemptSubmit(BaseModel):
    answers: list[AttemptAnswer] = Field(default_factory=list)


class ReadinessCreate(BaseModel):
    instructor_id: uuid.UUID | None = None
    enrollment_id: uuid.UUID | None = None
    assessment_date: datetime | None = None
    practical_training_status: str | None = None
    skill_assessment_summary: str | None = None
    theory_performance_summary: str | None = None
    safety_observations: str | None = None
    additional_practice_requirements: str | None = None
    readiness_status: ReadinessStatus
    instructor_remarks: str | None = None


class GuardianAccountCreate(BaseModel):
    email: EmailAddress
    full_name: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=8, max_length=255)


class GuardianAccessCreate(BaseModel):
    learner_id: uuid.UUID
    # Staff/owner supply this; a guardian omits it (self-request).
    guardian_user_id: uuid.UUID | None = None
    relationship: str | None = Field(default=None, max_length=100)
