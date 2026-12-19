"""Shared V2 scheduling helpers: timezone, settings, locks, validation.

Conflict protection (documented in models/scheduling.py): advisory locks
here + PostgreSQL exclusion constraints from migration 0002 when available.
"""
import logging
import uuid
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import settings as app_settings
from app.core.exceptions import ConflictError
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.learner import Learner
from app.models.scheduling import (
    ACTIVE_BOOKING_STATUSES, Booking, BookingHistory, Instructor,
    LearnerSchedulingPreference, LessonUsage, SchedulingSettings, Vehicle,
)
from app.models.user import User
from app.utils.audit import record_audit

logger = logging.getLogger("fastdrive.scheduling")
STAFF_ROLES = ("owner", "office_staff")


def is_staff(user: User) -> bool:
    """Owner/office staff have full scheduling operations."""
    return user.role in STAFF_ROLES


def school_tz(db: Session | None = None) -> ZoneInfo:
    """School timezone from settings row, else env, else Asia/Kolkata."""
    name = app_settings.school_timezone
    if db is not None:
        row = db.scalar(select(SchedulingSettings).limit(1))
        if row is not None and row.timezone:
            name = row.timezone
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        logger.warning("Unknown school timezone %r; falling back to Asia/Kolkata", name)
        return ZoneInfo("Asia/Kolkata")


def get_scheduling_settings(db: Session) -> SchedulingSettings:
    """Return the singleton settings row, creating defaults if absent."""
    row = db.scalar(select(SchedulingSettings).order_by(SchedulingSettings.created_at).limit(1))
    if row is None:
        row = SchedulingSettings(
            timezone=app_settings.school_timezone,
            cancellation_threshold_hours=3.0,
            late_cancellation_counts_as_used=True,
            no_show_counts_as_used=True,
            reminder_hours=[24, 2],
        )
        db.add(row)
        db.flush()
    return row


def to_utc(value: datetime, tz: ZoneInfo) -> datetime:
    """Normalise a datetime to UTC; naive values are school-local."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=tz)
    return value.astimezone(timezone.utc)


def now_utc() -> datetime:
    """Current UTC time."""
    return datetime.now(timezone.utc)


def advisory_locks(db: Session, keys: list[str]) -> None:
    """Take transaction advisory locks in deterministic (sorted) order.

    Serialises concurrent booking create/reschedule/edit attempts touching
    the same learner/instructor/vehicle/enrollment so validation re-runs
    against committed state and exactly one attempt succeeds. No-op on
    non-PostgreSQL dialects (exclusion constraints are PG-only too).
    """
    if db.bind is None or db.bind.dialect.name != "postgresql":
        return
    for key in sorted(set(keys)):
        db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": key})


def resource_lock_keys(
    learner_id: uuid.UUID | None = None,
    instructor_id: uuid.UUID | None = None,
    vehicle_id: uuid.UUID | None = None,
    enrollment_id: uuid.UUID | None = None,
) -> list[str]:
    """Advisory-lock keys for the resources a booking operation touches."""
    keys = []
    if learner_id:
        keys.append(f"fastdrive:learner:{learner_id}")
    if instructor_id:
        keys.append(f"fastdrive:instructor:{instructor_id}")
    if vehicle_id:
        keys.append(f"fastdrive:vehicle:{vehicle_id}")
    if enrollment_id:
        keys.append(f"fastdrive:enrollment:{enrollment_id}")
    return keys


def instructor_for_user(db: Session, user: User) -> Instructor | None:
    """Instructor record linked to a login, if any."""
    return db.scalar(select(Instructor).where(Instructor.user_id == user.id))


def overlapping_bookings(
    db: Session, start: datetime, end: datetime, *,
    learner_id: uuid.UUID | None = None,
    instructor_id: uuid.UUID | None = None,
    vehicle_id: uuid.UUID | None = None,
    exclude_booking_id: uuid.UUID | None = None,
) -> list[Booking]:
    """Active bookings overlapping [start, end) for one resource."""
    statement = select(Booking).where(
        Booking.status.in_(ACTIVE_BOOKING_STATUSES),
        Booking.start_datetime < end,
        Booking.end_datetime > start,
    )
    if learner_id:
        statement = statement.where(Booking.learner_id == learner_id)
    if instructor_id:
        statement = statement.where(Booking.instructor_id == instructor_id)
    if vehicle_id:
        statement = statement.where(Booking.vehicle_id == vehicle_id)
    if exclude_booking_id:
        statement = statement.where(Booking.id != exclude_booking_id)
    return list(db.scalars(statement.order_by(Booking.start_datetime)))


def _window_contains(windows, weekday: int, start_t: time, end_t: time) -> bool:
    return any(
        w.weekday == weekday and w.is_available
        and w.start_time <= start_t and end_t <= w.end_time
        for w in windows
    )


def instructor_unavailable_reasons(
    instructor: Instructor, start_utc: datetime, end_utc: datetime, tz: ZoneInfo,
) -> list[str]:
    """Why an instructor cannot teach [start, end): hours/breaks/leave."""
    reasons: list[str] = []
    if not instructor.is_active:
        reasons.append("Instructor is inactive")
        return reasons
    local_start = start_utc.astimezone(tz)
    local_end = end_utc.astimezone(tz)
    if local_start.date() != local_end.date() and not (
        local_end.time() == time(0, 0)
        and local_end.date() == local_start.date() + timedelta(days=1)
    ):
        reasons.append("Lesson crosses midnight in school time")
        return reasons
    end_t = time(23, 59, 59) if local_end.time() == time(0, 0) else local_end.time()
    if not _window_contains(
        instructor.availability, local_start.weekday(), local_start.time(), end_t
    ):
        reasons.append("Outside instructor working hours")
    for brk in instructor.breaks:
        applies = (
            brk.weekday == local_start.weekday()
            if brk.weekday is not None
            else brk.break_date == local_start.date()
        )
        if applies and brk.start_time < end_t and local_start.time() < brk.end_time:
            label = f" ({brk.reason})" if brk.reason else ""
            reasons.append(f"Instructor is on a break{label}")
    for leave in instructor.leave:
        if leave.approval_status != "approved":
            continue
        leave_start = to_utc(leave.start_datetime, tz)
        leave_end = to_utc(leave.end_datetime, tz)
        if leave_start < end_utc and start_utc < leave_end:
            reasons.append("Instructor is on approved leave")
    return reasons


def validate_slot(
    db: Session, *, learner: Learner, instructor: Instructor, vehicle: Vehicle,
    course: Course, start_utc: datetime, end_utc: datetime, tz: ZoneInfo,
    exclude_booking_id: uuid.UUID | None = None,
) -> None:
    """Raise 409/422 naming the resource when the slot cannot be booked.

    Called inside the booking transaction after advisory locks are taken,
    so the checks run against the latest committed state.
    """
    if course.vehicle_type not in (instructor.vehicle_types or []):
        raise HTTPException(
            status_code=422,
            detail=f"Instructor {instructor.full_name} is not qualified for "
                   f"{course.vehicle_type} lessons",
        )
    if vehicle.vehicle_type != course.vehicle_type:
        raise HTTPException(
            status_code=422,
            detail=f"Vehicle {vehicle.registration_number} is a {vehicle.vehicle_type}; "
                   f"the course requires a {course.vehicle_type}",
        )
    if vehicle.operational_status != "available":
        raise ConflictError(
            f"Vehicle {vehicle.registration_number} is {vehicle.operational_status}",
            existing_id=vehicle.id, resource="vehicle",
        )
    for reason in instructor_unavailable_reasons(instructor, start_utc, end_utc, tz):
        raise ConflictError(
            f"Instructor {instructor.full_name}: {reason}",
            existing_id=instructor.id, resource="instructor",
        )
    for resource, kwargs, label in (
        ("learner", {"learner_id": learner.id}, f"Learner {learner.full_name}"),
        ("instructor", {"instructor_id": instructor.id},
         f"Instructor {instructor.full_name}"),
        ("vehicle", {"vehicle_id": vehicle.id},
         f"Vehicle {vehicle.registration_number}"),
    ):
        clash = overlapping_bookings(
            db, start_utc, end_utc, exclude_booking_id=exclude_booking_id, **kwargs)
        if clash:
            raise ConflictError(
                f"{label} already has booking {clash[0].booking_code} at that time",
                existing_id=clash[0].id, resource=resource,
            )


def check_gender_preference(
    db: Session, learner: Learner, instructor: Instructor,
    override_preference: bool, override_reason: str | None,
) -> str | None:
    """Enforce the learner's preferred instructor gender.

    A mismatch is rejected unless staff explicitly send
    ``override_preference=true`` with a reason; the override is returned
    for auditing. Never silently substitute.
    """
    preference = db.scalar(
        select(LearnerSchedulingPreference).where(
            LearnerSchedulingPreference.learner_id == learner.id)
    )
    preferred = preference.preferred_instructor_gender if preference else None
    if not preferred or instructor.gender == preferred:
        return None
    if not override_preference:
        raise HTTPException(
            status_code=422,
            detail=f"Learner prefers a {preferred} instructor; "
                   f"{instructor.full_name} does not match that preference. "
                   "Send override_preference=true with override_reason to book anyway.",
        )
    if not override_reason or not override_reason.strip():
        raise HTTPException(
            status_code=422,
            detail="override_reason is required when override_preference is true",
        )
    return override_reason.strip()


def record_booking_history(
    db: Session, booking: Booking, action: str, actor: User | None,
    summary: str, metadata: dict | None = None,
) -> None:
    """Append booking history + audit log (same transaction)."""
    db.add(BookingHistory(
        booking_id=booking.id, action=action,
        actor_user_id=actor.id if actor else None,
        summary=summary, metadata_json=metadata or {},
    ))
    record_audit(
        db, actor.id if actor else None, f"booking.{action}", "booking",
        booking.id, summary, metadata or {},
    )
    logger.info("booking %s %s by %s", booking.booking_code, action,
                actor.email if actor else "system")


# --- payload builders -------------------------------------------------------
def instructor_payload(db: Session, instructor: Instructor, viewer: User) -> dict:
    """Instructor payload; gender only for owner/office staff."""
    count = len(list(db.scalars(
        select(Booking.id).where(
            Booking.instructor_id == instructor.id,
            Booking.status.in_(ACTIVE_BOOKING_STATUSES),
            Booking.end_datetime >= now_utc(),
        ))))
    return {
        "id": instructor.id,
        "instructor_code": instructor.instructor_code,
        "user_id": instructor.user_id,
        "full_name": instructor.full_name,
        "contact_number": instructor.contact_number,
        "email": instructor.email,
        "gender": instructor.gender if is_staff(viewer) else None,
        "qualification": instructor.qualification,
        "vehicle_types": list(instructor.vehicle_types or []),
        "is_active": instructor.is_active,
        "availability": [
            {"id": a.id, "weekday": a.weekday, "start_time": a.start_time,
             "end_time": a.end_time, "is_available": a.is_available}
            for a in sorted(instructor.availability, key=lambda a: (a.weekday, a.start_time))
        ],
        "breaks": [
            {"id": b.id, "weekday": b.weekday, "break_date": b.break_date,
             "start_time": b.start_time, "end_time": b.end_time, "reason": b.reason}
            for b in instructor.breaks
        ],
        "leave": [
            {"id": lv.id, "start_datetime": lv.start_datetime,
             "end_datetime": lv.end_datetime, "reason": lv.reason,
             "approval_status": lv.approval_status}
            for lv in sorted(instructor.leave, key=lambda lv: lv.start_datetime)
        ],
        "upcoming_lessons_count": count,
        "created_at": instructor.created_at,
        "updated_at": instructor.updated_at,
    }


def vehicle_payload(db: Session, vehicle: Vehicle) -> dict:
    """Vehicle payload; display status derives ``booked`` from bookings."""
    now = now_utc()
    upcoming = list(db.scalars(
        select(Booking.id).where(
            Booking.vehicle_id == vehicle.id,
            Booking.status.in_(ACTIVE_BOOKING_STATUSES),
            Booking.end_datetime >= now,
        )))
    current = db.scalar(select(Booking.id).where(
        Booking.vehicle_id == vehicle.id,
        Booking.status.in_(ACTIVE_BOOKING_STATUSES),
        Booking.start_datetime <= now, Booking.end_datetime > now,
    ))
    display = vehicle.operational_status
    if display == "available" and current is not None:
        display = "booked"
    return {
        "id": vehicle.id,
        "vehicle_code": vehicle.vehicle_code,
        "registration_number": vehicle.registration_number,
        "vehicle_type": vehicle.vehicle_type,
        "model": vehicle.model,
        "transmission_type": vehicle.transmission_type,
        "assigned_instructor_id": vehicle.assigned_instructor_id,
        "assigned_instructor_name": vehicle.assigned_instructor_name,
        "availability_status": vehicle.operational_status,
        "operational_status": vehicle.operational_status,
        "status": display,
        "notes": vehicle.notes,
        "upcoming_bookings_count": len(upcoming),
        "created_at": vehicle.created_at,
        "updated_at": vehicle.updated_at,
    }


def booking_payload(booking: Booking) -> dict:
    """Booking payload per BUILD-CONTRACT-V2."""
    return {
        "id": booking.id,
        "booking_code": booking.booking_code,
        "learner_id": booking.learner_id,
        "learner_name": booking.learner.full_name,
        "learner_code": booking.learner.learner_code,
        "enrollment_id": booking.enrollment_id,
        "enrollment_code": booking.enrollment.enrollment_code,
        "course_id": booking.course_id,
        "course_name": booking.course.name,
        "instructor_id": booking.instructor_id,
        "instructor_name": booking.instructor.full_name,
        "vehicle_id": booking.vehicle_id,
        "vehicle_registration_number": booking.vehicle.registration_number,
        "vehicle_type": booking.vehicle.vehicle_type,
        "start_datetime": booking.start_datetime,
        "end_datetime": booking.end_datetime,
        "lesson_duration_minutes": booking.lesson_duration_minutes,
        "pickup_location": booking.pickup_location,
        "special_instructions": booking.special_instructions,
        "status": booking.status,
        "lesson_type": booking.lesson_type,
        "extra_lesson_price_paise": booking.extra_lesson_price_paise,
        "billing_reference": (
            booking.extra_lesson.billing_reference if booking.extra_lesson else None),
        "payment_reference": booking.payment_reference,
        "created_by": booking.created_by,
        "created_by_name": booking.creator.full_name if booking.creator else None,
        "cancellation_reason": booking.cancellation_reason,
        "cancelled_at": booking.cancelled_at,
        "cancelled_by": booking.cancelled_by,
        "cancellation_counts_as_used": booking.cancellation_counts_as_used,
        "cancellation_requested_at": booking.cancellation_requested_at,
        "cancellation_request_reason": booking.cancellation_request_reason,
        "reschedule_count": booking.reschedule_count,
        "created_at": booking.created_at,
        "updated_at": booking.updated_at,
    }


def lesson_balance(db: Session, enrollment: Enrollment) -> dict:
    """Derived lesson counters for one enrollment.

    A booking reserves allowance while active (upcoming) without counting
    as used; used = completed included + late cancellations counting as
    used + no-shows counting as used (via LessonUsage rows).
    Remaining = total - used - upcoming included, never below 0.
    """
    bookings = list(db.scalars(
        select(Booking).where(Booking.enrollment_id == enrollment.id)))
    included = [b for b in bookings if b.lesson_type == "included"]
    extra = [b for b in bookings if b.lesson_type == "extra"]
    used = len(list(db.scalars(select(LessonUsage.id).where(
        LessonUsage.enrollment_id == enrollment.id,
        LessonUsage.lesson_type == "included",
        LessonUsage.counts_as_used.is_(True),
    ))))
    upcoming = sum(1 for b in included if b.status in ACTIVE_BOOKING_STATUSES)
    total = enrollment.course.lessons_count
    remaining = None if total is None else max(0, total - used - upcoming)
    return {
        "learner_id": enrollment.learner_id,
        "enrollment_id": enrollment.id,
        "course_id": enrollment.course_id,
        "course_name": enrollment.course.name,
        "total_lessons": total,
        "completed_lessons": sum(1 for b in included if b.status == "completed"),
        "upcoming_lessons": upcoming,
        "remaining_lessons": remaining,
        "cancelled_lessons": sum(1 for b in included if b.status == "cancelled"),
        "late_cancelled_lessons": sum(
            1 for b in included if b.status == "cancelled" and b.cancellation_counts_as_used),
        "no_show_lessons": sum(1 for b in included if b.status == "no_show"),
        "used_lessons": used,
        "extra_lessons": len([b for b in extra if b.status != "cancelled"]),
        "extra_lessons_completed": sum(1 for b in extra if b.status == "completed"),
        "extra_lessons_upcoming": sum(1 for b in extra if b.status in ACTIVE_BOOKING_STATUSES),
    }


def resolve_enrollment(
    db: Session, learner: Learner, enrollment_id: uuid.UUID | None,
) -> Enrollment:
    """Resolve a confirmed enrollment for booking/balance operations."""
    if enrollment_id is not None:
        enrollment = db.get(Enrollment, enrollment_id)
        if enrollment is None:
            raise HTTPException(status_code=404, detail="Enrollment not found")
        if enrollment.learner_id != learner.id:
            raise HTTPException(
                status_code=422, detail="Enrollment does not belong to this learner")
        if enrollment.status != "confirmed":
            raise HTTPException(
                status_code=422,
                detail=f"Enrollment is {enrollment.status}; a confirmed enrollment "
                       "is required to book lessons")
        return enrollment
    confirmed = list(db.scalars(select(Enrollment).where(
        Enrollment.learner_id == learner.id, Enrollment.status == "confirmed")))
    if not confirmed:
        raise HTTPException(
            status_code=422,
            detail="Learner has no confirmed enrollment; confirm an enrollment "
                   "before booking lessons")
    if len(confirmed) > 1:
        raise HTTPException(
            status_code=422,
            detail="Learner has multiple confirmed enrollments; "
                   "specify enrollment_id")
    return confirmed[0]
