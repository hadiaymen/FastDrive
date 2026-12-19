"""Training service: dashboards, lesson history, feedback, progress,
recommendations and readiness (V3). All figures come from real records;
cancelled/no-show lessons never count as completed, and there is no
combined overall progress percentage.
"""
import uuid
from collections import defaultdict
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.learner import Learner
from app.models.scheduling import Booking, Instructor
from app.models.training import (
    DrivingSkill, LessonFeedback, PracticeTestAttempt, ReadinessAssessment,
    SkillAssessment, TrainingRecommendation,
)
from app.models.user import User
from app.schemas.training import (
    FeedbackCreate, FeedbackUpdate, ReadinessCreate, RecommendationCreate,
    RecommendationUpdate,
)
from app.services import skill_service
from app.services.training_common import (
    current_enrollment, feedback_payload, feedback_summary, forbidden,
    instructor_assigned_learner_ids, instructor_for_user, is_staff,
    lesson_history_item, now_utc, resolve_write_instructor,
)
from app.utils.audit import record_audit

HISTORY_STATUSES = ("scheduled", "confirmed", "rescheduled", "completed")
AWAITING_READINESS_STATUSES = (
    "not_evaluated", "training_in_progress", "needs_more_practice")
FEEDBACK_FIELDS = (
    "lesson_objective", "skills_practised", "strengths", "improvement_areas",
    "observed_difficulties", "instructor_comments",
    "instructor_private_notes", "next_steps", "lesson_outcome", "recommendation",
)
SUBMIT_REQUIRED = (
    "lesson_outcome", "recommendation", "strengths", "improvement_areas",
    "instructor_comments",
)


# --- shared queries ----------------------------------------------------------

def _feedback_by_booking(db: Session, booking_ids: list[uuid.UUID]) -> dict:
    if not booking_ids:
        return {}
    return {f.booking_id: f for f in db.scalars(
        select(LessonFeedback).where(LessonFeedback.booking_id.in_(booking_ids)))}


def _pending_report_bookings(db: Session, instructor_id: uuid.UUID | None = None):
    """Completed bookings with no submitted feedback (newest first)."""
    submitted = select(LessonFeedback.booking_id).where(
        LessonFeedback.report_status == "submitted")
    stmt = (select(Booking)
            .where(Booking.status == "completed",
                   Booking.id.not_in(submitted))
            .order_by(Booking.start_datetime.desc()))
    if instructor_id is not None:
        stmt = stmt.where(Booking.instructor_id == instructor_id)
    return stmt


def _latest_readiness(db: Session, learner_id: uuid.UUID) -> ReadinessAssessment | None:
    return db.scalar(
        select(ReadinessAssessment)
        .where(ReadinessAssessment.learner_id == learner_id)
        .order_by(ReadinessAssessment.assessment_date.desc(),
                  ReadinessAssessment.created_at.desc()).limit(1))


def _learners_with_completed_lessons(db: Session) -> set[uuid.UUID]:
    return set(db.scalars(select(Booking.learner_id).where(
        Booking.status == "completed").distinct()))


def awaiting_readiness_learner_ids(db: Session) -> list[uuid.UUID]:
    """≥1 completed lesson and no/latest readiness still in training."""
    result = []
    for learner_id in _learners_with_completed_lessons(db):
        latest = _latest_readiness(db, learner_id)
        if latest is None or latest.readiness_status in AWAITING_READINESS_STATUSES:
            result.append(learner_id)
    return result


def _learners_requiring_improvement(db: Session) -> set[uuid.UUID]:
    """Any current skill rating ≤2 or high-priority pending recommendation."""
    result: set[uuid.UUID] = set()
    learner_ids = set(db.scalars(select(SkillAssessment.learner_id).distinct()))
    for learner_id in learner_ids:
        ratings = skill_service.current_ratings(db, learner_id).values()
        if any(r is not None and r <= 2 for r in ratings):
            result.add(learner_id)
    result |= set(db.scalars(select(TrainingRecommendation.learner_id).where(
        TrainingRecommendation.priority == "high",
        TrainingRecommendation.review_status == "pending").distinct()))
    return result


def attempt_summary(attempt: PracticeTestAttempt) -> dict:
    """Practice-test attempt summary row (with learner/test names)."""
    return {
        "attempt_id": attempt.id,
        "id": attempt.id,
        "practice_test_id": attempt.practice_test_id,
        "test_id": attempt.practice_test_id,
        "test_title": attempt.practice_test.title if attempt.practice_test else None,
        "learner_id": attempt.learner_id,
        "learner_name": attempt.learner.full_name if attempt.learner else None,
        "started_at": attempt.started_at,
        "submitted_at": attempt.submitted_at,
        "time_taken_seconds": attempt.time_taken_seconds,
        "total_questions": attempt.total_questions,
        "correct_answers": attempt.correct_answers,
        "incorrect_answers": attempt.incorrect_answers,
        "unanswered_questions": attempt.unanswered_questions,
        "score_percentage": attempt.score_percentage,
        "result_status": attempt.result_status,
        "attempt_status": attempt.attempt_status,
    }


# --- dashboards --------------------------------------------------------------

def training_dashboard(db: Session) -> dict:
    """Owner/staff training overview (contract definitions)."""
    active = db.scalar(select(func.count()).select_from(Learner).where(
        Learner.status == "active")) or 0
    completed_total = db.scalar(select(func.count()).select_from(Booking).where(
        Booking.status == "completed")) or 0
    pending_reports = db.scalar(
        select(func.count()).select_from(_pending_report_bookings(db).subquery())) or 0
    with_lessons = _learners_with_completed_lessons(db)
    assessed = set(db.scalars(select(SkillAssessment.learner_id).distinct()))
    recent_attempts = list(db.scalars(
        select(PracticeTestAttempt)
        .where(PracticeTestAttempt.attempt_status.in_(("submitted", "expired")))
        .order_by(PracticeTestAttempt.submitted_at.desc()).limit(10)))
    recent_feedback = list(db.scalars(
        select(LessonFeedback)
        .where(LessonFeedback.report_status == "submitted")
        .order_by(LessonFeedback.submitted_at.desc()).limit(10)))
    return {
        "active_learners_in_training": active,
        "completed_lessons_total": completed_total,
        "pending_reports": pending_reports,
        "learners_requiring_improvement": len(_learners_requiring_improvement(db)),
        "pending_skill_assessments": len(with_lessons - assessed),
        "recent_theory_attempts": [attempt_summary(a) for a in recent_attempts],
        "learners_awaiting_readiness": len(awaiting_readiness_learner_ids(db)),
        "recent_feedback": [feedback_summary(f) for f in recent_feedback],
    }


def instructor_dashboard(db: Session, user: User) -> dict:
    """Instructor overview; unlinked instructor logins see empty data."""
    instructor = instructor_for_user(db, user)
    if instructor is None:
        return {"assigned_learners_count": 0, "completed_lessons_count": 0,
                "pending_reports_count": 0, "pending_feedback": [],
                "learners_requiring_attention": [], "recent_reports": []}
    assigned = instructor_assigned_learner_ids(db, instructor.id)
    completed = db.scalar(select(func.count()).select_from(Booking).where(
        Booking.instructor_id == instructor.id,
        Booking.status == "completed")) or 0
    pending = list(db.scalars(_pending_report_bookings(db, instructor.id).limit(20)))
    feedback_map = _feedback_by_booking(db, [b.id for b in pending])
    pending_count = db.scalar(select(func.count()).select_from(
        _pending_report_bookings(db, instructor.id).subquery())) or 0
    attention = []
    for learner_id in assigned:
        reasons = []
        ratings = skill_service.current_ratings(db, learner_id).values()
        low = sum(1 for r in ratings if r is not None and r <= 2)
        if low:
            reasons.append(f"{low} skill(s) rated 2 or below")
        high = db.scalar(select(func.count()).select_from(TrainingRecommendation)
                         .where(TrainingRecommendation.learner_id == learner_id,
                                TrainingRecommendation.priority == "high",
                                TrainingRecommendation.review_status == "pending")) or 0
        if high:
            reasons.append(f"{high} high-priority recommendation(s) pending")
        if reasons:
            learner = db.get(Learner, learner_id)
            attention.append({
                "learner_id": learner_id,
                "learner_name": learner.full_name if learner else None,
                "reason": "; ".join(reasons),
            })
    recent = list(db.scalars(
        select(LessonFeedback)
        .where(LessonFeedback.instructor_id == instructor.id,
               LessonFeedback.report_status == "submitted")
        .order_by(LessonFeedback.submitted_at.desc()).limit(10)))
    return {
        "assigned_learners_count": len(assigned),
        "completed_lessons_count": completed,
        "pending_reports_count": pending_count,
        "pending_feedback": [
            lesson_history_item(b, feedback_map.get(b.id)) for b in pending],
        "learners_requiring_attention": attention,
        "recent_reports": [feedback_summary(f) for f in recent],
    }


def instructor_learners(db: Session, user: User, search: str | None,
                        page: int, page_size: int) -> dict:
    """Assigned learners with training rollups (envelope)."""
    instructor = instructor_for_user(db, user)
    rows: list[dict] = []
    if instructor is not None:
        for learner_id in instructor_assigned_learner_ids(db, instructor.id):
            learner = db.get(Learner, learner_id)
            if learner is None:
                continue
            if search and search.lower() not in learner.full_name.lower() \
                    and search.lower() not in learner.learner_code.lower():
                continue
            rows.append(_instructor_learner_row(db, learner))
    rows.sort(key=lambda r: r["full_name"].lower())
    total = len(rows)
    start = (page - 1) * page_size
    return {"items": rows[start:start + page_size], "total": total,
            "page": page, "page_size": page_size}


def _instructor_learner_row(db: Session, learner: Learner) -> dict:
    enrollment = current_enrollment(db, learner.id)
    course = db.get(Course, enrollment.course_id) if enrollment else None
    completed = db.scalar(select(func.count()).select_from(Booking).where(
        Booking.learner_id == learner.id, Booking.status == "completed")) or 0
    total_lessons = course.lessons_count if course else None
    latest_lesson = db.scalar(select(func.max(Booking.start_datetime)).where(
        Booking.learner_id == learner.id, Booking.status == "completed"))
    latest_feedback = db.scalar(select(func.max(LessonFeedback.submitted_at)).where(
        LessonFeedback.learner_id == learner.id,
        LessonFeedback.report_status == "submitted"))
    ratings = skill_service.current_ratings(db, learner.id).values()
    latest_attempt = db.scalar(
        select(PracticeTestAttempt).where(
            PracticeTestAttempt.learner_id == learner.id,
            PracticeTestAttempt.score_percentage.is_not(None))
        .order_by(PracticeTestAttempt.submitted_at.desc()).limit(1))
    readiness = _latest_readiness(db, learner.id)
    return {
        "learner_id": learner.id,
        "learner_code": learner.learner_code,
        "full_name": learner.full_name,
        "course_name": course.name if course else None,
        "completed_lessons": completed,
        "remaining_lessons": (
            max(total_lessons - completed, 0) if total_lessons is not None else None),
        "latest_lesson_at": latest_lesson,
        "latest_feedback_at": latest_feedback,
        "skills_requiring_attention_count": sum(
            1 for r in ratings if r is not None and r <= 2),
        "latest_theory_score_percentage": (
            latest_attempt.score_percentage if latest_attempt else None),
        "readiness_status": (
            readiness.readiness_status if readiness else "not_evaluated"),
    }


# --- lesson history / detail -------------------------------------------------

def lesson_history(
    db: Session, learner: Learner, *, status: str | None,
    instructor_id: uuid.UUID | None, course_id: uuid.UUID | None,
    date_from: datetime | None, date_to: datetime | None,
    completed_only: bool, page: int, page_size: int,
) -> dict:
    """Envelope + summary; default scheduled/confirmed/rescheduled/completed."""
    stmt = select(Booking).where(Booking.learner_id == learner.id)
    if status:
        stmt = stmt.where(Booking.status == status)
    elif completed_only:
        stmt = stmt.where(Booking.status == "completed")
    else:
        stmt = stmt.where(Booking.status.in_(HISTORY_STATUSES))
    if instructor_id is not None:
        stmt = stmt.where(Booking.instructor_id == instructor_id)
    if course_id is not None:
        stmt = stmt.where(Booking.course_id == course_id)
    if date_from is not None:
        stmt = stmt.where(Booking.start_datetime >= date_from)
    if date_to is not None:
        stmt = stmt.where(Booking.start_datetime <= date_to)
    stmt = stmt.order_by(Booking.start_datetime.desc())
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    bookings = list(db.scalars(
        stmt.offset((page - 1) * page_size).limit(page_size)))
    feedback_map = _feedback_by_booking(db, [b.id for b in bookings])
    completed_stmt = select(Booking).where(
        Booking.learner_id == learner.id, Booking.status == "completed")
    total_completed = db.scalar(
        select(func.count()).select_from(completed_stmt.subquery())) or 0
    latest_completed = db.scalar(select(func.max(Booking.start_datetime)).where(
        Booking.learner_id == learner.id, Booking.status == "completed"))
    submitted = db.scalar(select(func.count()).select_from(LessonFeedback).where(
        LessonFeedback.learner_id == learner.id,
        LessonFeedback.report_status == "submitted")) or 0
    return {
        "items": [lesson_history_item(b, feedback_map.get(b.id)) for b in bookings],
        "total": total, "page": page, "page_size": page_size,
        "summary": {
            "total_completed": total_completed,
            "latest_completed_at": latest_completed,
            "reports_submitted": submitted,
            "reports_pending": max(total_completed - submitted, 0),
        },
    }


def pending_feedback(db: Session, user: User, page: int, page_size: int) -> dict:
    """Completed lessons without submitted feedback (own for instructors)."""
    if user.role == "instructor":
        instructor = instructor_for_user(db, user)
        if instructor is None:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        stmt = _pending_report_bookings(db, instructor.id)
    elif is_staff(user):
        stmt = _pending_report_bookings(db)
    else:
        raise forbidden()
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    bookings = list(db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)))
    feedback_map = _feedback_by_booking(db, [b.id for b in bookings])
    return {
        "items": [lesson_history_item(b, feedback_map.get(b.id)) for b in bookings],
        "total": total, "page": page, "page_size": page_size,
    }


def lesson_detail(db: Session, booking: Booking, viewer: User) -> dict:
    """Lesson + feedback (visibility-filtered) + assessments + recommendations."""
    feedback = db.scalar(select(LessonFeedback).where(
        LessonFeedback.booking_id == booking.id))
    if feedback is not None and viewer.role in ("learner", "guardian") \
            and feedback.report_status != "submitted":
        feedback = None
    assessments = list(db.scalars(
        select(SkillAssessment).where(SkillAssessment.booking_id == booking.id)
        .order_by(SkillAssessment.assessment_date.desc())))
    recommendations = []
    if feedback is not None:
        recommendations = list(db.scalars(
            select(TrainingRecommendation).where(
                TrainingRecommendation.related_feedback_id == feedback.id)
            .order_by(TrainingRecommendation.created_at.desc())))
    return {
        "lesson": lesson_history_item(
            booking, db.scalar(select(LessonFeedback).where(
                LessonFeedback.booking_id == booking.id))),
        "feedback": feedback_payload(db, feedback, viewer) if feedback else None,
        "skill_assessments": [skill_service.assessment_payload(a)
                              for a in assessments],
        "recommendations": [recommendation_payload(r) for r in recommendations],
    }


# --- feedback ----------------------------------------------------------------

def _validate_submitted(values: dict) -> None:
    missing = [f for f in SUBMIT_REQUIRED
               if values.get(f) is None
               or (isinstance(values.get(f), str) and not values[f].strip())]
    if missing:
        raise HTTPException(
            status_code=422,
            detail="Submitted feedback requires: " + ", ".join(missing))


def _feedback_values(payload: FeedbackCreate | FeedbackUpdate) -> dict:
    values = {}
    for field in FEEDBACK_FIELDS:
        value = getattr(payload, field)
        values[field] = value.value if hasattr(value, "value") else value
    return values


def create_feedback(
    db: Session, booking: Booking, payload: FeedbackCreate, actor: User,
) -> dict:
    """Create draft/submitted feedback for a completed lesson."""
    if actor.role == "instructor":
        instructor = instructor_for_user(db, actor)
        if instructor is None or instructor.id != booking.instructor_id:
            raise forbidden("Only the lesson's instructor can submit its feedback")
    elif not is_staff(actor):
        raise forbidden("You do not have permission to perform this action")
    if booking.status != "completed":
        raise HTTPException(
            status_code=422,
            detail="Feedback can only be recorded for a completed lesson")
    existing = db.scalar(select(LessonFeedback).where(
        LessonFeedback.booking_id == booking.id))
    if existing is not None:
        raise ConflictError("Feedback already exists for this lesson",
                            existing_id=existing.id)
    values = _feedback_values(payload)
    if payload.report_status.value == "submitted":
        _validate_submitted(values)
    feedback = LessonFeedback(
        booking_id=booking.id, learner_id=booking.learner_id,
        instructor_id=booking.instructor_id,
        enrollment_id=booking.enrollment_id,
        report_status=payload.report_status.value,
        submitted_at=now_utc() if payload.report_status.value == "submitted" else None,
        created_by=actor.id, updated_by=actor.id, **values)
    db.add(feedback)
    db.flush()
    if feedback.report_status == "submitted":
        record_audit(db, actor.id, "lesson_feedback.submitted", "lesson_feedback",
                     feedback.id,
                     f"Feedback submitted for booking {booking.booking_code}",
                     {"booking_id": str(booking.id),
                      "learner_id": str(booking.learner_id)})
    db.commit()
    db.refresh(feedback)
    return feedback_payload(db, feedback, actor)


def update_feedback(
    db: Session, feedback: LessonFeedback, payload: FeedbackUpdate, actor: User,
) -> dict:
    """Patch feedback; editing submitted = audited correction."""
    if actor.role == "instructor":
        instructor = instructor_for_user(db, actor)
        if instructor is None or instructor.id != feedback.instructor_id:
            raise forbidden("Only the feedback author can edit this report")
    elif not is_staff(actor):
        raise forbidden("You do not have permission to perform this action")
    changes = {k: (v.value if hasattr(v, "value") else v)
               for k, v in payload.model_dump(exclude_unset=True).items()}
    new_status = changes.pop("report_status", None)
    was_submitted = feedback.report_status == "submitted"
    if was_submitted and new_status == "draft":
        raise HTTPException(
            status_code=422, detail="A submitted report cannot return to draft")
    merged = {f: getattr(feedback, f) for f in FEEDBACK_FIELDS}
    merged.update(changes)
    target_status = new_status or feedback.report_status
    if target_status == "submitted":
        _validate_submitted(merged)
    snapshot = {f: getattr(feedback, f) for f in FEEDBACK_FIELDS}
    snapshot["report_status"] = feedback.report_status
    for field, value in changes.items():
        setattr(feedback, field, value)
    feedback.updated_by = actor.id
    if was_submitted and changes:
        feedback.is_corrected = True
        feedback.revision_count += 1
        record_audit(
            db, actor.id, "lesson_feedback.corrected", "lesson_feedback",
            feedback.id, f"Feedback corrected (revision {feedback.revision_count})",
            {"previous": {k: (str(v) if v is not None else None)
                          for k, v in snapshot.items()},
             "changed_fields": sorted(changes.keys())})
    if not was_submitted and target_status == "submitted":
        feedback.report_status = "submitted"
        feedback.submitted_at = now_utc()
        record_audit(db, actor.id, "lesson_feedback.submitted", "lesson_feedback",
                     feedback.id, "Feedback draft submitted",
                     {"booking_id": str(feedback.booking_id),
                      "learner_id": str(feedback.learner_id)})
    db.flush()
    db.commit()
    db.refresh(feedback)
    return feedback_payload(db, feedback, actor)


def learner_feedback(
    db: Session, learner: Learner, viewer: User, page: int, page_size: int,
) -> dict:
    """Feedback list; learner/guardian see submitted only, notes stripped."""
    stmt = (select(LessonFeedback)
            .where(LessonFeedback.learner_id == learner.id)
            .order_by(LessonFeedback.created_at.desc()))
    if viewer.role in ("learner", "guardian"):
        stmt = stmt.where(LessonFeedback.report_status == "submitted")
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)))
    return {"items": [feedback_payload(db, f, viewer) for f in rows],
            "total": total, "page": page, "page_size": page_size}


# --- recommendations ---------------------------------------------------------

def recommendation_payload(row: TrainingRecommendation) -> dict:
    return {
        "id": row.id,
        "learner_id": row.learner_id,
        "enrollment_id": row.enrollment_id,
        "instructor_id": row.instructor_id,
        "instructor_name": row.instructor.full_name if row.instructor else None,
        "driving_skill_id": row.driving_skill_id,
        "skill_name": row.skill.name if row.skill else None,
        "related_feedback_id": row.related_feedback_id,
        "recommendation_text": row.recommendation_text,
        "priority": row.priority,
        "review_status": row.review_status,
        "reviewed_at": row.reviewed_at,
        "reviewed_by": row.reviewed_by,
        "created_by": row.created_by,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def list_recommendations(
    db: Session, learner: Learner, review_status: str | None,
) -> list[dict]:
    stmt = (select(TrainingRecommendation)
            .where(TrainingRecommendation.learner_id == learner.id)
            .order_by(TrainingRecommendation.created_at.desc()))
    if review_status:
        stmt = stmt.where(TrainingRecommendation.review_status == review_status)
    return [recommendation_payload(r) for r in db.scalars(stmt)]


def create_recommendation(
    db: Session, learner: Learner, payload: RecommendationCreate, actor: User,
) -> dict:
    """Instructor assigned to learner, or staff (instructor optional)."""
    instructor_id = payload.instructor_id
    if actor.role == "instructor":
        instructor = resolve_write_instructor(db, actor, learner.id, None)
        instructor_id = instructor.id
    elif is_staff(actor):
        if instructor_id is not None and db.get(Instructor, instructor_id) is None:
            raise HTTPException(status_code=404, detail="Instructor not found")
    else:
        raise forbidden("You do not have permission to perform this action")
    if payload.driving_skill_id is not None and \
            db.get(DrivingSkill, payload.driving_skill_id) is None:
        raise HTTPException(status_code=404, detail="Driving skill not found")
    if payload.related_feedback_id is not None:
        feedback = db.get(LessonFeedback, payload.related_feedback_id)
        if feedback is None or feedback.learner_id != learner.id:
            raise HTTPException(
                status_code=422, detail="Related feedback is not for this learner")
    enrollment_id = payload.enrollment_id
    if enrollment_id is None:
        enrollment = current_enrollment(db, learner.id)
        enrollment_id = enrollment.id if enrollment else None
    row = TrainingRecommendation(
        learner_id=learner.id, enrollment_id=enrollment_id,
        instructor_id=instructor_id,
        driving_skill_id=payload.driving_skill_id,
        related_feedback_id=payload.related_feedback_id,
        recommendation_text=payload.recommendation_text,
        priority=payload.priority.value, review_status="pending",
        created_by=actor.id)
    db.add(row)
    db.flush()
    record_audit(db, actor.id, "training_recommendation.created",
                 "training_recommendation", row.id,
                 f"Recommendation created for {learner.full_name}",
                 {"priority": row.priority})
    db.commit()
    db.refresh(row)
    return recommendation_payload(row)


def update_recommendation(
    db: Session, row: TrainingRecommendation, payload: RecommendationUpdate,
    actor: User,
) -> dict:
    """Creator instructor or staff; reviewed/completed stamps reviewer."""
    if actor.role == "instructor":
        instructor = instructor_for_user(db, actor)
        if instructor is None or row.instructor_id != instructor.id:
            raise forbidden("Only the recommendation's instructor can update it")
    elif not is_staff(actor):
        raise forbidden("You do not have permission to perform this action")
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(row, field, value.value if hasattr(value, "value") else value)
    if changes.get("review_status") is not None:
        if row.review_status in ("reviewed", "completed"):
            row.reviewed_at = now_utc()
            row.reviewed_by = actor.id
        else:
            row.reviewed_at = None
            row.reviewed_by = None
    db.flush()
    db.commit()
    db.refresh(row)
    return recommendation_payload(row)


# --- progress ----------------------------------------------------------------

def learner_progress(db: Session, learner: Learner) -> dict:
    """Per-dimension progress from real records; NO overall percentage."""
    enrollment = current_enrollment(db, learner.id)
    course = db.get(Course, enrollment.course_id) if enrollment else None
    enrollment_out = None
    if enrollment is not None:
        counts = defaultdict(int)
        extra = 0
        for booking in db.scalars(select(Booking).where(
                Booking.enrollment_id == enrollment.id)):
            counts[booking.status] += 1
            if booking.lesson_type == "extra" and booking.status == "completed":
                extra += 1
        total_lessons = course.lessons_count if course else None
        completed = counts["completed"]
        enrollment_out = {
            "id": enrollment.id,
            "status": enrollment.status,
            "total_lessons": total_lessons,
            "completed_lessons": completed,
            "upcoming_lessons": counts["scheduled"] + counts["confirmed"]
            + counts["rescheduled"],
            "remaining_lessons": (
                max(total_lessons - completed, 0)
                if total_lessons is not None else None),
            "cancelled_lessons": counts["cancelled"],
            "no_show_lessons": counts["no_show"],
            "extra_lessons": extra,
            "lesson_completion_percentage": (
                round(100.0 * completed / total_lessons, 1)
                if total_lessons else None),
            "basis": "Completed lessons / course lesson allowance for the "
                     "current enrollment; cancelled and no-show lessons "
                     "never count as completed.",
        }
    attempts = list(db.scalars(
        select(PracticeTestAttempt).where(
            PracticeTestAttempt.learner_id == learner.id,
            PracticeTestAttempt.score_percentage.is_not(None))
        .order_by(PracticeTestAttempt.submitted_at.asc())))
    scores = [a.score_percentage for a in attempts]
    theory = {
        "attempts": len(attempts),
        "highest_score_percentage": max(scores) if scores else None,
        "latest_score_percentage": scores[-1] if scores else None,
        "average_score_percentage": (
            round(sum(scores) / len(scores), 1) if scores else None),
        "latest_attempt_at": attempts[-1].submitted_at if attempts else None,
        "basis": "Submitted internal practice-test attempts scored by the "
                 "backend; not an official RTO result.",
    }
    readiness = _latest_readiness(db, learner.id)
    readiness_out = (
        {"status": readiness.readiness_status,
         "assessed_at": readiness.assessment_date,
         "instructor_name": readiness.instructor.full_name
         if readiness.instructor else None,
         "remarks": readiness.instructor_remarks}
        if readiness else {"status": "not_evaluated"})
    latest_feedback = db.scalar(
        select(LessonFeedback).where(
            LessonFeedback.learner_id == learner.id,
            LessonFeedback.report_status == "submitted")
        .order_by(LessonFeedback.submitted_at.desc()).limit(1))
    open_recommendations = [recommendation_payload(r) for r in db.scalars(
        select(TrainingRecommendation).where(
            TrainingRecommendation.learner_id == learner.id,
            TrainingRecommendation.review_status == "pending")
        .order_by(TrainingRecommendation.created_at.desc()))]
    # Charts: skill average per assessment date, theory scores, monthly lessons.
    by_date: dict[str, list[int]] = defaultdict(list)
    for row in db.scalars(select(SkillAssessment).where(
            SkillAssessment.learner_id == learner.id,
            SkillAssessment.rating.is_not(None))
            .order_by(SkillAssessment.assessment_date)):
        by_date[row.assessment_date.date().isoformat()].append(row.rating)
    by_month: dict[str, int] = defaultdict(int)
    for booking in db.scalars(select(Booking).where(
            Booking.learner_id == learner.id, Booking.status == "completed")):
        by_month[booking.start_datetime.strftime("%Y-%m")] += 1
    return {
        "learner": {"id": learner.id, "learner_code": learner.learner_code,
                    "full_name": learner.full_name, "status": learner.status},
        "course": ({"id": course.id, "name": course.name,
                    "vehicle_type": course.vehicle_type} if course else None),
        "enrollment": enrollment_out,
        "skills": skill_service.skill_summary(db, learner),
        "theory": theory,
        "readiness": readiness_out,
        "latest_feedback": (
            feedback_summary(latest_feedback) if latest_feedback else None),
        "recommendations": open_recommendations,
        "charts": {
            "skill_trend": [
                {"date": date, "average_rating": round(sum(v) / len(v), 2)}
                for date, v in sorted(by_date.items())],
            "theory_trend": [
                {"date": a.submitted_at.date().isoformat() if a.submitted_at else None,
                 "score_percentage": a.score_percentage,
                 "test_title": a.practice_test.title if a.practice_test else None}
                for a in attempts],
            "lesson_activity": [
                {"month": month, "completed": count}
                for month, count in sorted(by_month.items())],
        },
    }


# --- readiness ---------------------------------------------------------------

def readiness_payload(row: ReadinessAssessment) -> dict:
    return {
        "id": row.id,
        "learner_id": row.learner_id,
        "learner_name": row.learner.full_name if row.learner else None,
        "enrollment_id": row.enrollment_id,
        "instructor_id": row.instructor_id,
        "instructor_name": row.instructor.full_name if row.instructor else None,
        "assessment_date": row.assessment_date,
        "practical_training_status": row.practical_training_status,
        "skill_assessment_summary": row.skill_assessment_summary,
        "theory_performance_summary": row.theory_performance_summary,
        "safety_observations": row.safety_observations,
        "additional_practice_requirements": row.additional_practice_requirements,
        "readiness_status": row.readiness_status,
        "instructor_remarks": row.instructor_remarks,
        "created_by": row.created_by,
        "created_at": row.created_at,
    }


def readiness_overview(db: Session, learner: Learner) -> dict:
    """Current + history + objective criteria snapshot."""
    history = list(db.scalars(
        select(ReadinessAssessment)
        .where(ReadinessAssessment.learner_id == learner.id)
        .order_by(ReadinessAssessment.assessment_date.desc(),
                  ReadinessAssessment.created_at.desc())))
    enrollment = current_enrollment(db, learner.id)
    course = db.get(Course, enrollment.course_id) if enrollment else None
    completed = db.scalar(select(func.count()).select_from(Booking).where(
        Booking.learner_id == learner.id, Booking.status == "completed")) or 0
    skills_data = skill_service.learner_skills(db, learner)
    essential = [s for c in skills_data["categories"] for s in c["skills"]
                 if s["is_essential"]]
    attempts = list(db.scalars(
        select(PracticeTestAttempt).where(
            PracticeTestAttempt.learner_id == learner.id,
            PracticeTestAttempt.score_percentage.is_not(None))
        .order_by(PracticeTestAttempt.submitted_at.asc())))
    scores = [a.score_percentage for a in attempts]
    return {
        "current": readiness_payload(history[0]) if history else None,
        "history": [readiness_payload(r) for r in history],
        "criteria": {
            "lessons_completed": completed,
            "lessons_total": course.lessons_count if course else None,
            "essential_skills_total": len(essential),
            "essential_skills_competent": sum(
                1 for s in essential
                if s["current_rating"] is not None and s["current_rating"] >= 4),
            "essential_skills_not_assessed": [
                s["name"] for s in essential if s["current_rating"] is None],
            "skills_requiring_improvement": [
                s["name"] for c in skills_data["categories"] for s in c["skills"]
                if s["current_rating"] is not None and s["current_rating"] <= 2],
            "theory_attempts": len(attempts),
            "theory_best_score_percentage": max(scores) if scores else None,
            "theory_latest_score_percentage": scores[-1] if scores else None,
        },
    }


def create_readiness(
    db: Session, learner: Learner, payload: ReadinessCreate, actor: User,
) -> dict:
    """Instructor-assigned or staff; never auto-created by the system."""
    instructor = resolve_write_instructor(
        db, actor, learner.id, payload.instructor_id)
    if payload.readiness_status.value == "recommended_for_test" and not (
            payload.safety_observations and payload.safety_observations.strip()):
        raise HTTPException(
            status_code=422,
            detail="recommended_for_test requires safety_observations")
    enrollment_id = payload.enrollment_id
    if enrollment_id is None:
        enrollment = current_enrollment(db, learner.id)
        enrollment_id = enrollment.id if enrollment else None
    row = ReadinessAssessment(
        learner_id=learner.id, enrollment_id=enrollment_id,
        instructor_id=instructor.id,
        assessment_date=payload.assessment_date or now_utc(),
        practical_training_status=payload.practical_training_status,
        skill_assessment_summary=payload.skill_assessment_summary,
        theory_performance_summary=payload.theory_performance_summary,
        safety_observations=payload.safety_observations,
        additional_practice_requirements=payload.additional_practice_requirements,
        readiness_status=payload.readiness_status.value,
        instructor_remarks=payload.instructor_remarks,
        created_by=actor.id, created_at=now_utc())
    db.add(row)
    db.flush()
    record_audit(db, actor.id, "readiness_assessment.created",
                 "readiness_assessment", row.id,
                 f"Readiness {row.readiness_status} recorded for "
                 f"{learner.full_name}",
                 {"learner_id": str(learner.id),
                  "instructor_id": str(instructor.id)})
    db.commit()
    db.refresh(row)
    return readiness_payload(row)


def pending_readiness(db: Session, user: User) -> list[dict]:
    """Learners awaiting readiness (instructors: only their learners)."""
    learner_ids = awaiting_readiness_learner_ids(db)
    if user.role == "instructor":
        instructor = instructor_for_user(db, user)
        if instructor is None:
            return []
        assigned = instructor_assigned_learner_ids(db, instructor.id)
        learner_ids = [i for i in learner_ids if i in assigned]
    elif not is_staff(user):
        raise forbidden()
    rows = []
    for learner_id in learner_ids:
        learner = db.get(Learner, learner_id)
        if learner is None:
            continue
        completed = db.scalar(select(func.count()).select_from(Booking).where(
            Booking.learner_id == learner_id,
            Booking.status == "completed")) or 0
        latest = _latest_readiness(db, learner_id)
        enrollment = current_enrollment(db, learner_id)
        course = db.get(Course, enrollment.course_id) if enrollment else None
        rows.append({
            "learner_id": learner.id,
            "learner_code": learner.learner_code,
            "full_name": learner.full_name,
            "course_name": course.name if course else None,
            "completed_lessons": completed,
            "readiness_status": (
                latest.readiness_status if latest else "not_evaluated"),
            "latest_assessment_at": latest.assessment_date if latest else None,
        })
    rows.sort(key=lambda r: r["full_name"].lower())
    return rows
