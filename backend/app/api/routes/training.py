"""Training routes (V3): dashboards, feedback, skills, progress, readiness.

Thin routes; logic + access control live in the training/skill services.
Route order matters: literal segments (``feedback/pending``,
``readiness/pending``, ``skills/...``) register before ``{id}`` paths.
"""
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles, require_staff
from app.models.learner import Learner
from app.models.scheduling import Booking
from app.models.training import (
    LessonFeedback, ReadinessAssessment, TrainingRecommendation,
)
from app.models.user import User
from app.schemas.training import (
    DrivingSkillCreate, DrivingSkillUpdate, FeedbackCreate, FeedbackUpdate,
    ReadinessCreate, RecommendationCreate, RecommendationUpdate,
    SkillAssessmentsCreate, SkillCategoryCreate, SkillCategoryUpdate,
)
from app.services import skill_service, training_service
from app.services.training_common import (
    assert_can_view_learner, can_view_learner, feedback_payload, forbidden,
)
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["training"])
require_instructor = require_roles("instructor")


def _booking_or_404(db: Session, booking_id: uuid.UUID) -> Booking:
    booking = db.get(Booking, booking_id)
    if booking is None:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return booking


# --- dashboards --------------------------------------------------------------

@router.get("/training/dashboard")
def training_dashboard(
    db: Session = Depends(get_db), _: User = Depends(require_staff),
) -> dict:
    """Owner/staff training overview."""
    return training_service.training_dashboard(db)


@router.get("/training/instructor/dashboard")
def instructor_dashboard(
    db: Session = Depends(get_db), current_user: User = Depends(require_instructor),
) -> dict:
    """Instructor overview (empty when the login is unlinked)."""
    return training_service.instructor_dashboard(db, current_user)


@router.get("/training/instructor/learners")
def instructor_learners(
    search: str | None = None,
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), current_user: User = Depends(require_instructor),
) -> dict:
    """Learners assigned to the instructor, with training rollups."""
    return training_service.instructor_learners(
        db, current_user, search, page, page_size)


# --- feedback: pending before {feedback_id} ----------------------------------

@router.get("/training/feedback/pending")
def pending_feedback(
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Completed lessons awaiting submitted feedback."""
    return training_service.pending_feedback(db, current_user, page, page_size)


@router.patch("/training/feedback/{feedback_id}")
def update_feedback(
    feedback_id: uuid.UUID, payload: FeedbackUpdate,
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Edit feedback; editing a submitted report is a correction."""
    feedback = db.get(LessonFeedback, feedback_id)
    if feedback is None:
        raise HTTPException(status_code=404, detail="Feedback not found")
    return training_service.update_feedback(db, feedback, payload, current_user)


# --- readiness: pending before {assessment_id} -------------------------------

@router.get("/training/readiness/pending")
def pending_readiness(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> list:
    """Learners awaiting a readiness assessment."""
    return training_service.pending_readiness(db, current_user)


@router.get("/training/readiness/{assessment_id}")
def get_readiness(
    assessment_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """One readiness assessment (can_view_learner)."""
    row = db.get(ReadinessAssessment, assessment_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Readiness assessment not found")
    if not can_view_learner(db, current_user, row.learner_id):
        raise forbidden()
    return training_service.readiness_payload(row)


# --- skills template ---------------------------------------------------------

@router.get("/training/skills/categories")
def list_skill_categories(
    vehicle_type: str | None = None, include_inactive: bool = False,
    db: Session = Depends(get_db), _: User = Depends(get_current_user),
) -> list:
    """Skill template with nested skills (any authenticated role)."""
    return skill_service.list_categories(db, vehicle_type, include_inactive)


@router.post("/training/skills/categories", status_code=status.HTTP_201_CREATED)
def create_skill_category(
    payload: SkillCategoryCreate, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> dict:
    """Create a skill category (owner/staff)."""
    return skill_service.create_category(db, payload, actor)


@router.patch("/training/skills/categories/{category_id}")
def update_skill_category(
    category_id: uuid.UUID, payload: SkillCategoryUpdate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Patch a skill category (owner/staff)."""
    return skill_service.update_category(db, category_id, payload, actor)


@router.post("/training/skills/categories/{category_id}/skills",
             status_code=status.HTTP_201_CREATED)
def create_driving_skill(
    category_id: uuid.UUID, payload: DrivingSkillCreate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Add a skill to a category (owner/staff)."""
    return skill_service.create_skill(db, category_id, payload, actor)


@router.patch("/training/skills/{skill_id}")
def update_driving_skill(
    skill_id: uuid.UUID, payload: DrivingSkillUpdate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Patch a skill (owner/staff)."""
    return skill_service.update_skill(db, skill_id, payload, actor)


@router.post("/training/skill-assessments", status_code=status.HTTP_201_CREATED)
def create_skill_assessments(
    payload: SkillAssessmentsCreate, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list:
    """Bulk skill assessments (assigned instructor or staff on behalf)."""
    return skill_service.create_assessments(db, payload, current_user)


# --- learner-scoped ----------------------------------------------------------

@router.get("/training/learners/{learner_id}/lesson-history")
def lesson_history(
    learner_id: uuid.UUID,
    status_filter: str | None = Query(None, alias="status"),
    instructor_id: uuid.UUID | None = None,
    course_id: uuid.UUID | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    completed_only: bool = False,
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Lesson history envelope + summary (can_view_learner)."""
    learner = assert_can_view_learner(db, current_user, learner_id)
    return training_service.lesson_history(
        db, learner, status=status_filter, instructor_id=instructor_id,
        course_id=course_id, date_from=date_from, date_to=date_to,
        completed_only=completed_only, page=page, page_size=page_size)


@router.get("/training/learners/{learner_id}/feedback")
def learner_feedback(
    learner_id: uuid.UUID,
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Feedback list; learner/guardian submitted-only, notes stripped."""
    learner = assert_can_view_learner(db, current_user, learner_id)
    return training_service.learner_feedback(
        db, learner, current_user, page, page_size)


@router.get("/training/learners/{learner_id}/skills")
def learner_skills(
    learner_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Applicable skills with current rating, trend and summary."""
    learner = assert_can_view_learner(db, current_user, learner_id)
    return skill_service.learner_skills(db, learner)


@router.get("/training/learners/{learner_id}/skill-history")
def skill_history(
    learner_id: uuid.UUID, skill_id: uuid.UUID | None = None,
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Assessment history, newest first (can_view_learner)."""
    learner = assert_can_view_learner(db, current_user, learner_id)
    rows, total = paginate(
        db, skill_service.skill_history_statement(learner.id, skill_id),
        page, page_size)
    return list_envelope(
        [skill_service.assessment_payload(r) for r in rows], total, page, page_size)


@router.get("/training/learners/{learner_id}/progress")
def learner_progress(
    learner_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Per-dimension progress (no combined overall percentage)."""
    learner = assert_can_view_learner(db, current_user, learner_id)
    return training_service.learner_progress(db, learner)


@router.get("/training/learners/{learner_id}/recommendations")
def list_recommendations(
    learner_id: uuid.UUID, review_status: str | None = None,
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> list:
    """Recommendations for a learner (can_view_learner)."""
    learner = assert_can_view_learner(db, current_user, learner_id)
    return training_service.list_recommendations(db, learner, review_status)


@router.post("/training/learners/{learner_id}/recommendations",
             status_code=status.HTTP_201_CREATED)
def create_recommendation(
    learner_id: uuid.UUID, payload: RecommendationCreate,
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Add a recommendation (assigned instructor or staff)."""
    learner = db.get(Learner, learner_id)
    if learner is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    return training_service.create_recommendation(
        db, learner, payload, current_user)


@router.patch("/training/recommendations/{recommendation_id}")
def update_recommendation(
    recommendation_id: uuid.UUID, payload: RecommendationUpdate,
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Update text/priority/review status (creator instructor or staff)."""
    row = db.get(TrainingRecommendation, recommendation_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    return training_service.update_recommendation(db, row, payload, current_user)


@router.get("/training/learners/{learner_id}/readiness")
def learner_readiness(
    learner_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Current readiness + history + criteria (can_view_learner)."""
    learner = assert_can_view_learner(db, current_user, learner_id)
    return training_service.readiness_overview(db, learner)


@router.post("/training/learners/{learner_id}/readiness",
             status_code=status.HTTP_201_CREATED)
def create_readiness(
    learner_id: uuid.UUID, payload: ReadinessCreate,
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Record readiness (assigned instructor or staff; never automatic)."""
    learner = db.get(Learner, learner_id)
    if learner is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    return training_service.create_readiness(db, learner, payload, current_user)


# --- lesson-scoped -----------------------------------------------------------

@router.get("/training/lessons/{booking_id}")
def lesson_detail(
    booking_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Lesson + feedback + skill assessments + recommendations."""
    booking = _booking_or_404(db, booking_id)
    if not can_view_learner(db, current_user, booking.learner_id):
        raise forbidden()
    return training_service.lesson_detail(db, booking, current_user)


@router.get("/training/lessons/{booking_id}/feedback")
def get_lesson_feedback(
    booking_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Feedback for one lesson, or 404 (can_view_learner)."""
    booking = _booking_or_404(db, booking_id)
    if not can_view_learner(db, current_user, booking.learner_id):
        raise forbidden()
    feedback = db.scalar(select(LessonFeedback).where(
        LessonFeedback.booking_id == booking.id))
    if feedback is None or (current_user.role in ("learner", "guardian")
                            and feedback.report_status != "submitted"):
        raise HTTPException(status_code=404, detail="Feedback not found")
    return feedback_payload(db, feedback, current_user)


@router.post("/training/lessons/{booking_id}/feedback",
             status_code=status.HTTP_201_CREATED)
def create_lesson_feedback(
    booking_id: uuid.UUID, payload: FeedbackCreate,
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Create draft/submitted feedback (lesson instructor or staff)."""
    booking = _booking_or_404(db, booking_id)
    return training_service.create_feedback(db, booking, payload, current_user)
