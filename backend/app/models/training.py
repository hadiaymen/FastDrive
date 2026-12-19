"""V3 training models: feedback, skills, theory tests, readiness, guardians.

History-bearing tables (``skill_assessments``, ``readiness_assessments``,
``practice_test_attempts``) are append-only through the API: corrections are
new rows, never edits, so progress/trend calculations stay truthful.
"""
import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    JSON, Boolean, CheckConstraint, DateTime, Float, ForeignKey, Index,
    Integer, String, Text, UniqueConstraint, Uuid, func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enquiry import _enum
from app.models.enums import (
    AttemptStatus, DifficultyLevel, FeedbackRecommendation,
    GuardianAccessStatus, LessonOutcome, ReadinessStatus,
    RecommendationPriority, RecommendationReviewStatus, ReportStatus,
    TestResultStatus, VehicleType,
)

if TYPE_CHECKING:
    from app.models.course import Course
    from app.models.enrollment import Enrollment
    from app.models.learner import Learner
    from app.models.scheduling import Booking, Instructor
    from app.models.user import User


class LessonFeedback(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Instructor report for one completed lesson (one per booking)."""

    __tablename__ = "lesson_feedback"
    __table_args__ = (
        Index("ix_lesson_feedback_learner", "learner_id"),
        Index("ix_lesson_feedback_instructor", "instructor_id"),
    )

    booking_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("bookings.id"), unique=True, nullable=False, index=True)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False)
    instructor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("instructors.id"), nullable=False)
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("enrollments.id"), nullable=False)
    lesson_objective: Mapped[str | None] = mapped_column(Text, nullable=True)
    skills_practised: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    strengths: Mapped[str | None] = mapped_column(Text, nullable=True)
    improvement_areas: Mapped[str | None] = mapped_column(Text, nullable=True)
    observed_difficulties: Mapped[str | None] = mapped_column(Text, nullable=True)
    instructor_comments: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Never exposed to learner/guardian payloads (stripped in the service).
    instructor_private_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    next_steps: Mapped[str | None] = mapped_column(Text, nullable=True)
    lesson_outcome: Mapped[str | None] = mapped_column(
        _enum(LessonOutcome, "lesson_outcome"), nullable=True)
    recommendation: Mapped[str | None] = mapped_column(
        _enum(FeedbackRecommendation, "feedback_recommendation"), nullable=True)
    report_status: Mapped[str] = mapped_column(
        _enum(ReportStatus, "report_status"),
        default=ReportStatus.draft.value, nullable=False, index=True)
    is_corrected: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    revision_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    booking: Mapped["Booking"] = relationship("Booking")
    learner: Mapped["Learner"] = relationship("Learner")
    instructor: Mapped["Instructor"] = relationship("Instructor")
    enrollment: Mapped["Enrollment"] = relationship("Enrollment")


class SkillCategory(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Skill template grouping; vehicle_type NULL applies to both."""

    __tablename__ = "skill_categories"

    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    vehicle_type: Mapped[str | None] = mapped_column(
        _enum(VehicleType, "vehicle_type"), nullable=True, index=True)
    course_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("courses.id", ondelete="SET NULL"), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    course: Mapped["Course | None"] = relationship("Course")
    skills: Mapped[list["DrivingSkill"]] = relationship(
        "DrivingSkill", back_populates="category",
        order_by="DrivingSkill.display_order")


class DrivingSkill(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """One assessable skill inside a category."""

    __tablename__ = "driving_skills"

    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("skill_categories.id", ondelete="CASCADE"),
        nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_essential: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    category: Mapped[SkillCategory] = relationship(
        "SkillCategory", back_populates="skills")


class SkillAssessment(UUIDPrimaryKeyMixin, Base):
    """One rating observation. rating NULL = explicitly Not Assessed.

    Append-only: the latest row per (learner, skill) is the current state;
    an explicit NULL latest row resets the skill to not-assessed.
    """

    __tablename__ = "skill_assessments"
    __table_args__ = (
        CheckConstraint("rating IS NULL OR (rating >= 1 AND rating <= 5)",
                        name="ck_skill_assessment_rating"),
        Index("ix_skill_assessments_learner_skill", "learner_id", "driving_skill_id"),
    )

    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False, index=True)
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("enrollments.id", ondelete="SET NULL"), nullable=True)
    booking_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("bookings.id", ondelete="SET NULL"), nullable=True)
    instructor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("instructors.id"), nullable=False, index=True)
    driving_skill_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("driving_skills.id"), nullable=False, index=True)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    observation: Mapped[str | None] = mapped_column(Text, nullable=True)
    assessment_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False)

    learner: Mapped["Learner"] = relationship("Learner")
    instructor: Mapped["Instructor"] = relationship("Instructor")
    skill: Mapped[DrivingSkill] = relationship("DrivingSkill")


class TrainingRecommendation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Instructor/staff recommendation for a learner, with review state."""

    __tablename__ = "training_recommendations"

    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False, index=True)
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("enrollments.id", ondelete="SET NULL"), nullable=True)
    instructor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("instructors.id", ondelete="SET NULL"), nullable=True)
    driving_skill_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("driving_skills.id", ondelete="SET NULL"), nullable=True)
    related_feedback_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("lesson_feedback.id", ondelete="SET NULL"), nullable=True)
    recommendation_text: Mapped[str] = mapped_column(Text, nullable=False)
    priority: Mapped[str] = mapped_column(
        _enum(RecommendationPriority, "recommendation_priority"),
        default=RecommendationPriority.medium.value, nullable=False, index=True)
    review_status: Mapped[str] = mapped_column(
        _enum(RecommendationReviewStatus, "recommendation_review_status"),
        default=RecommendationReviewStatus.pending.value, nullable=False, index=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    learner: Mapped["Learner"] = relationship("Learner")
    instructor: Mapped["Instructor | None"] = relationship("Instructor")
    skill: Mapped["DrivingSkill | None"] = relationship("DrivingSkill")


class TheoryCategory(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Theory question grouping (signs / rules / knowledge)."""

    __tablename__ = "theory_categories"

    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    questions: Mapped[list["TheoryQuestion"]] = relationship(
        "TheoryQuestion", back_populates="category")


class TheoryQuestion(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Internal practice MCQ (not official RTO content)."""

    __tablename__ = "theory_questions"

    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("theory_categories.id"), nullable=False, index=True)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    question_image_url: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    difficulty_level: Mapped[str] = mapped_column(
        _enum(DifficultyLevel, "difficulty_level"),
        default=DifficultyLevel.beginner.value, nullable=False)
    explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    category: Mapped[TheoryCategory] = relationship(
        "TheoryCategory", back_populates="questions")
    options: Mapped[list["TheoryAnswerOption"]] = relationship(
        "TheoryAnswerOption", back_populates="question",
        cascade="all, delete-orphan", order_by="TheoryAnswerOption.display_order")


class TheoryAnswerOption(UUIDPrimaryKeyMixin, Base):
    """One answer option; exactly one per question is_correct (service rule)."""

    __tablename__ = "theory_answer_options"

    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("theory_questions.id", ondelete="CASCADE"),
        nullable=False, index=True)
    option_text: Mapped[str] = mapped_column(Text, nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    question: Mapped[TheoryQuestion] = relationship(
        "TheoryQuestion", back_populates="options")


class PracticeTest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Internal theory practice test definition."""

    __tablename__ = "practice_tests"

    title: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    question_count: Mapped[int] = mapped_column(Integer, nullable=False)
    passing_percentage: Mapped[int] = mapped_column(Integer, nullable=False)
    difficulty_level: Mapped[str | None] = mapped_column(
        _enum(DifficultyLevel, "difficulty_level"), nullable=True)
    # JSON list of theory category id strings; empty = all categories.
    category_ids: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    randomize_questions: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False)
    show_explanations: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class PracticeTestAttempt(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """One learner attempt; scored by the backend on submission."""

    __tablename__ = "practice_test_attempts"
    __table_args__ = (
        Index("ix_practice_attempts_learner", "learner_id", "started_at"),
    )

    practice_test_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("practice_tests.id"), nullable=False, index=True)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True)
    time_taken_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    correct_answers: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    incorrect_answers: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unanswered_questions: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False)
    score_percentage: Mapped[float | None] = mapped_column(Float, nullable=True)
    result_status: Mapped[str | None] = mapped_column(
        _enum(TestResultStatus, "test_result_status"), nullable=True)
    attempt_status: Mapped[str] = mapped_column(
        _enum(AttemptStatus, "attempt_status"),
        default=AttemptStatus.in_progress.value, nullable=False, index=True)

    practice_test: Mapped[PracticeTest] = relationship("PracticeTest")
    learner: Mapped["Learner"] = relationship("Learner")
    responses: Mapped[list["PracticeTestResponse"]] = relationship(
        "PracticeTestResponse", back_populates="attempt",
        cascade="all, delete-orphan", order_by="PracticeTestResponse.display_order")


class PracticeTestResponse(UUIDPrimaryKeyMixin, Base):
    """Fixed question set of an attempt (rows created at start)."""

    __tablename__ = "practice_test_responses"
    __table_args__ = (
        UniqueConstraint("attempt_id", "question_id",
                         name="uq_attempt_question"),
    )

    attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("practice_test_attempts.id", ondelete="CASCADE"),
        nullable=False, index=True)
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("theory_questions.id"), nullable=False)
    selected_option_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("theory_answer_options.id", ondelete="SET NULL"),
        nullable=True)
    is_correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    answered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True)

    attempt: Mapped[PracticeTestAttempt] = relationship(
        "PracticeTestAttempt", back_populates="responses")
    question: Mapped[TheoryQuestion] = relationship("TheoryQuestion")


class ReadinessAssessment(UUIDPrimaryKeyMixin, Base):
    """Instructor readiness judgement; history preserved, never auto-created."""

    __tablename__ = "readiness_assessments"

    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False, index=True)
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("enrollments.id", ondelete="SET NULL"), nullable=True)
    instructor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("instructors.id"), nullable=False, index=True)
    assessment_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False)
    practical_training_status: Mapped[str | None] = mapped_column(Text, nullable=True)
    skill_assessment_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    theory_performance_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    safety_observations: Mapped[str | None] = mapped_column(Text, nullable=True)
    additional_practice_requirements: Mapped[str | None] = mapped_column(
        Text, nullable=True)
    readiness_status: Mapped[str] = mapped_column(
        _enum(ReadinessStatus, "readiness_status"), nullable=False, index=True)
    instructor_remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False)

    learner: Mapped["Learner"] = relationship("Learner")
    instructor: Mapped["Instructor"] = relationship("Instructor")


class GuardianAccess(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Guardian <-> learner link; only `approved` grants read access.

    One row per (learner, guardian): re-requesting after revoke reopens the
    same row back to pending (enforced in the guardian service).
    """

    __tablename__ = "guardian_access"
    __table_args__ = (
        UniqueConstraint("learner_id", "guardian_user_id",
                         name="uq_guardian_learner"),
    )

    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False, index=True)
    guardian_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id"), nullable=False, index=True)
    # Attribute renamed: `relationship` would shadow the ORM helper below.
    relationship_label: Mapped[str | None] = mapped_column(
        "relationship", String(100), nullable=True)
    access_status: Mapped[str] = mapped_column(
        _enum(GuardianAccessStatus, "guardian_access_status"),
        default=GuardianAccessStatus.pending.value, nullable=False, index=True)
    requested_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True)

    learner: Mapped["Learner"] = relationship("Learner")
    guardian_user: Mapped["User"] = relationship(
        "User", foreign_keys=[guardian_user_id])
