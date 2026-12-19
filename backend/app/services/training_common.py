"""Shared V3 helpers: learner access control and payload builders.

Access model (contract): owner/office_staff see every learner; a learner
sees only their own profile; an instructor sees learners they have a
scheduled/confirmed/rescheduled/completed booking with; a guardian sees
learners with an *approved* GuardianAccess link. Everything else is 403.
"""
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.learner import Learner
from app.models.scheduling import Booking, Instructor
from app.models.training import GuardianAccess, LessonFeedback
from app.models.user import User

STAFF_ROLES = ("owner", "office_staff")
# Booking statuses that make an instructor "assigned" to a learner.
ASSIGNED_BOOKING_STATUSES = ("scheduled", "confirmed", "rescheduled", "completed")


def is_staff(user: User) -> bool:
    """Owner/office staff."""
    return user.role in STAFF_ROLES


def now_utc() -> datetime:
    """Current UTC time."""
    return datetime.now(timezone.utc)


def forbidden(detail: str = "You do not have access to this learner") -> HTTPException:
    """403 with the contract error shape."""
    return HTTPException(status_code=403, detail=detail)


def instructor_for_user(db: Session, user: User) -> Instructor | None:
    """The Instructor row linked to a login, if any."""
    if user.role != "instructor":
        return None
    return db.scalar(select(Instructor).where(Instructor.user_id == user.id))


def instructor_assigned_learner_ids(db: Session, instructor_id: uuid.UUID) -> set[uuid.UUID]:
    """Learners this instructor has a live/completed booking with."""
    return set(db.scalars(
        select(Booking.learner_id).where(
            Booking.instructor_id == instructor_id,
            Booking.status.in_(ASSIGNED_BOOKING_STATUSES)).distinct()))


def can_view_learner(db: Session, user: User, learner_id: uuid.UUID) -> bool:
    """Contract access check for any learner-scoped training data."""
    if is_staff(user):
        return True
    if user.role == "learner":
        return user.learner_id == learner_id
    if user.role == "instructor":
        instructor = instructor_for_user(db, user)
        if instructor is None:
            return False
        return learner_id in instructor_assigned_learner_ids(db, instructor.id)
    if user.role == "guardian":
        return db.scalar(select(GuardianAccess.id).where(
            GuardianAccess.guardian_user_id == user.id,
            GuardianAccess.learner_id == learner_id,
            GuardianAccess.access_status == "approved")) is not None
    return False


def assert_can_view_learner(db: Session, user: User, learner_id: uuid.UUID) -> Learner:
    """Return the learner if visible to `user`, else 404/403.

    Staff asking for a missing learner get 404; non-staff without access
    get 403 without confirming existence.
    """
    learner = db.get(Learner, learner_id)
    if learner is None:
        if is_staff(user):
            raise HTTPException(status_code=404, detail="Learner not found")
        raise forbidden()
    if not can_view_learner(db, user, learner_id):
        raise forbidden()
    return learner


def resolve_write_instructor(
    db: Session, user: User, learner_id: uuid.UUID,
    instructor_id: uuid.UUID | None,
) -> Instructor:
    """Instructor identity for a training write (feedback/skills/etc.).

    Instructor users act as their linked Instructor row and must be
    assigned to the learner; staff/owner must name the instructor the
    record belongs to. Learner/guardian writes are always 403.
    """
    if user.role == "instructor":
        instructor = instructor_for_user(db, user)
        if instructor is None:
            raise forbidden("Your login is not linked to an instructor profile")
        if learner_id not in instructor_assigned_learner_ids(db, instructor.id):
            raise forbidden("You are not assigned to this learner")
        return instructor
    if is_staff(user):
        if instructor_id is None:
            raise HTTPException(
                status_code=422,
                detail="instructor_id is required when staff record training data")
        instructor = db.get(Instructor, instructor_id)
        if instructor is None:
            raise HTTPException(status_code=404, detail="Instructor not found")
        return instructor
    raise forbidden("You do not have permission to perform this action")


def current_enrollment(db: Session, learner_id: uuid.UUID) -> Enrollment | None:
    """Latest non-cancelled enrollment (confirmed preferred), else latest."""
    rows = list(db.scalars(
        select(Enrollment).where(Enrollment.learner_id == learner_id)
        .order_by(Enrollment.created_at.desc())))
    if not rows:
        return None
    for row in rows:
        if row.status == "confirmed":
            return row
    for row in rows:
        if row.status != "cancelled":
            return row
    return rows[0]


def learner_vehicle_type(db: Session, learner: Learner) -> str | None:
    """Vehicle type from the current enrollment's course, else preference."""
    enrollment = current_enrollment(db, learner.id)
    if enrollment is not None:
        course = db.get(Course, enrollment.course_id)
        if course is not None:
            return course.vehicle_type
    return learner.preferred_vehicle_type


def report_status_for(booking: Booking, feedback: LessonFeedback | None) -> str | None:
    """History report_status: null unless completed; corrected wins."""
    if booking.status != "completed":
        return None
    if feedback is None:
        return "pending"
    if feedback.report_status == "draft":
        return "draft"
    return "corrected" if feedback.is_corrected else "submitted"


def lesson_history_item(booking: Booking, feedback: LessonFeedback | None) -> dict:
    """One lesson-history row (contract shape)."""
    return {
        "booking_id": booking.id,
        "booking_code": booking.booking_code,
        "learner_id": booking.learner_id,
        "learner_name": booking.learner.full_name if booking.learner else None,
        "instructor_id": booking.instructor_id,
        "instructor_name": booking.instructor.full_name if booking.instructor else None,
        "vehicle_id": booking.vehicle_id,
        "vehicle_registration": (
            booking.vehicle.registration_number if booking.vehicle else None),
        "course_id": booking.course_id,
        "course_name": booking.course.name if booking.course else None,
        "enrollment_id": booking.enrollment_id,
        "start_datetime": booking.start_datetime,
        "end_datetime": booking.end_datetime,
        "lesson_duration_minutes": booking.lesson_duration_minutes,
        "lesson_type": booking.lesson_type,
        "booking_status": booking.status,
        "report_status": report_status_for(booking, feedback),
        "feedback_id": feedback.id if feedback else None,
    }


def feedback_payload(db: Session, feedback: LessonFeedback, viewer: User) -> dict:
    """Full feedback object; private notes stripped for learner/guardian."""
    booking = feedback.booking
    payload = {
        "id": feedback.id,
        "booking_id": feedback.booking_id,
        "learner_id": feedback.learner_id,
        "learner_name": feedback.learner.full_name if feedback.learner else None,
        "instructor_id": feedback.instructor_id,
        "instructor_name": (
            feedback.instructor.full_name if feedback.instructor else None),
        "enrollment_id": feedback.enrollment_id,
        "booking_code": booking.booking_code if booking else None,
        "lesson_date": booking.start_datetime if booking else None,
        "course_name": booking.course.name if booking and booking.course else None,
        "vehicle_registration": (
            booking.vehicle.registration_number
            if booking and booking.vehicle else None),
        "lesson_objective": feedback.lesson_objective,
        "skills_practised": feedback.skills_practised or [],
        "strengths": feedback.strengths,
        "improvement_areas": feedback.improvement_areas,
        "observed_difficulties": feedback.observed_difficulties,
        "instructor_comments": feedback.instructor_comments,
        "instructor_private_notes": feedback.instructor_private_notes,
        "next_steps": feedback.next_steps,
        "lesson_outcome": feedback.lesson_outcome,
        "recommendation": feedback.recommendation,
        "report_status": feedback.report_status,
        "is_corrected": feedback.is_corrected,
        "revision_count": feedback.revision_count,
        "submitted_at": feedback.submitted_at,
        "created_by": feedback.created_by,
        "updated_by": feedback.updated_by,
        "created_at": feedback.created_at,
        "updated_at": feedback.updated_at,
    }
    if viewer.role in ("learner", "guardian"):
        payload["instructor_private_notes"] = None
    return payload


def feedback_summary(feedback: LessonFeedback) -> dict:
    """Compact feedback row for dashboards / progress (no private notes)."""
    booking = feedback.booking
    return {
        "id": feedback.id,
        "booking_id": feedback.booking_id,
        "booking_code": booking.booking_code if booking else None,
        "learner_id": feedback.learner_id,
        "learner_name": feedback.learner.full_name if feedback.learner else None,
        "instructor_id": feedback.instructor_id,
        "instructor_name": (
            feedback.instructor.full_name if feedback.instructor else None),
        "lesson_date": booking.start_datetime if booking else None,
        "lesson_outcome": feedback.lesson_outcome,
        "recommendation": feedback.recommendation,
        "report_status": feedback.report_status,
        "is_corrected": feedback.is_corrected,
        "submitted_at": feedback.submitted_at,
        "created_at": feedback.created_at,
    }
