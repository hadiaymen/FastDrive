"""Booking lifecycle + availability search.

Every mutating operation runs in one transaction: advisory locks on the
learner/instructor/vehicle/enrollment (deterministic order), revalidation
against committed state, then booking + history + usage/extra-lesson +
notifications + audit together — no partial bookings. PostgreSQL exclusion
constraints (migration 0002) are the database-level backstop; an
IntegrityError from them is translated to a 409 naming the resource.
"""
import logging
import uuid
from datetime import datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.exceptions import ConflictError
from app.models.course import Course
from app.models.learner import Learner
from app.models.scheduling import (
    ACTIVE_BOOKING_STATUSES, Booking, ExtraLesson, Instructor, LessonUsage,
    Vehicle,
)
from app.models.user import User
from app.schemas.scheduling import (
    BookingAction, BookingCancel, BookingCreate, BookingReschedule, BookingUpdate,
)
from app.services import notification_service
from app.services.scheduling_common import (
    advisory_locks, check_gender_preference, get_scheduling_settings,
    instructor_for_user, instructor_payload, instructor_unavailable_reasons,
    is_staff, lesson_balance, now_utc,
    record_booking_history, resolve_enrollment, resource_lock_keys,
    school_tz, to_utc, validate_slot, vehicle_payload,
)
from app.services.ws_manager import manager as ws_manager
from app.utils.codes import next_code

logger = logging.getLogger("fastdrive.scheduling")

_BOOKING_LOADS = (
    joinedload(Booking.learner), joinedload(Booking.enrollment),
    joinedload(Booking.course), joinedload(Booking.instructor),
    joinedload(Booking.vehicle), joinedload(Booking.creator),
)


def get_booking(db: Session, booking_id: uuid.UUID) -> Booking | None:
    """Fetch a booking with payload relations loaded."""
    return db.scalar(
        select(Booking).options(*_BOOKING_LOADS).where(Booking.id == booking_id))


def _commit_or_conflict(db: Session) -> None:
    """Commit, translating exclusion-constraint violations to 409s."""
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        message = str(exc.orig) if exc.orig else str(exc)
        for resource in ("learner", "instructor", "vehicle"):
            if f"ex_bookings_{resource}" in message:
                raise ConflictError(
                    f"The {resource} already has a booking at that time",
                    resource=resource) from None
        logger.exception("booking commit failed: %s", message)
        raise ConflictError(
            "Booking conflicts with an existing booking", resource="booking") from None


def _broadcast(action: str, booking: Booking) -> None:
    ws_manager.broadcast_booking_changed(
        action, booking.id, booking.learner_id, booking.instructor_id,
        booking.vehicle_id)


def assert_booking_visible(db: Session, booking: Booking, user: User) -> None:
    """ID-tamper guard: staff all, learner own, instructor assigned only."""
    if is_staff(user):
        return
    if user.role == "learner" and user.learner_id == booking.learner_id:
        return
    if user.role == "instructor":
        instructor = instructor_for_user(db, user)
        if instructor is not None and instructor.id == booking.instructor_id:
            return
    raise HTTPException(status_code=403, detail="You do not have access to this booking")


def _extra_price(course: Course, explicit: int | None) -> int:
    """Price for an extra/refresher lesson (explicit > course extra > price)."""
    if explicit is not None:
        return explicit
    if course.extra_lesson_price_paise is not None:
        return course.extra_lesson_price_paise
    if course.lessons_count is None:  # pay-per-lesson (refresher) course price
        return course.price_paise
    raise HTTPException(
        status_code=422,
        detail="No extra-lesson price is set for this course; "
               "supply extra_lesson_price_paise")


def create_booking(db: Session, payload: BookingCreate, actor: User) -> Booking:
    """Create a booking (staff only; enforced by route)."""
    if payload.status is not None and payload.status.value not in ("scheduled", "confirmed"):
        raise HTTPException(
            status_code=422, detail="Booking status may only be scheduled or confirmed")
    learner = db.get(Learner, payload.learner_id)
    if learner is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    instructor = db.get(Instructor, payload.instructor_id)
    if instructor is None:
        raise HTTPException(status_code=404, detail="Instructor not found")
    vehicle = db.get(Vehicle, payload.vehicle_id)
    if vehicle is None:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    advisory_locks(db, resource_lock_keys(
        learner_id=learner.id, instructor_id=instructor.id, vehicle_id=vehicle.id)
        + ["fastdrive:booking-code"])
    # Re-read under lock so validation sees the latest committed state.
    db.refresh(learner)
    db.refresh(instructor)
    db.refresh(vehicle)
    enrollment = resolve_enrollment(db, learner, payload.enrollment_id)
    advisory_locks(db, resource_lock_keys(enrollment_id=enrollment.id))
    course = enrollment.course
    tz = school_tz(db)
    start = to_utc(payload.start_datetime, tz)
    duration = course.lesson_duration_minutes
    end = start + timedelta(minutes=duration)

    override_reason = check_gender_preference(
        db, learner, instructor, payload.override_preference, payload.override_reason)

    # Included vs extra lesson determination.
    balance = lesson_balance(db, enrollment)
    wants_extra = payload.lesson_type is not None and payload.lesson_type.value == "extra"
    if course.lessons_count is None:
        lesson_type = "extra"  # refresher / pay-per-lesson
    elif wants_extra:
        lesson_type = "extra"
    elif (balance["remaining_lessons"] or 0) > 0:
        lesson_type = "included"
    elif payload.allow_extra:
        lesson_type = "extra"
    else:
        raise HTTPException(
            status_code=422,
            detail="Included lesson allowance is exhausted for this enrollment; "
                   "send allow_extra=true to book a paid extra lesson")
    extra_price = (
        _extra_price(course, payload.extra_lesson_price_paise)
        if lesson_type == "extra" else None)

    validate_slot(
        db, learner=learner, instructor=instructor, vehicle=vehicle,
        course=course, start_utc=start, end_utc=end, tz=tz)

    booking = Booking(
        booking_code=next_code(db, Booking, Booking.booking_code, "BKG"),
        learner_id=learner.id, enrollment_id=enrollment.id, course_id=course.id,
        instructor_id=instructor.id, vehicle_id=vehicle.id,
        start_datetime=start, end_datetime=end, lesson_duration_minutes=duration,
        pickup_location=payload.pickup_location,
        special_instructions=payload.special_instructions,
        status=payload.status.value if payload.status else "scheduled",
        lesson_type=lesson_type, extra_lesson_price_paise=extra_price,
        payment_reference=payload.payment_reference, created_by=actor.id,
    )
    db.add(booking)
    db.flush()
    if lesson_type == "extra":
        db.add(ExtraLesson(
            booking_id=booking.id, enrollment_id=enrollment.id,
            learner_id=learner.id, price_paise=extra_price,
            billing_reference=next_code(
                db, ExtraLesson, ExtraLesson.billing_reference, "EXT"),
            payment_reference=payload.payment_reference, status=booking.status))
        db.flush()
    metadata = {"lesson_type": lesson_type, "extra_lesson_price_paise": extra_price}
    if override_reason:
        metadata["preference_override_reason"] = override_reason
    record_booking_history(
        db, booking, "created", actor,
        f"Booking {booking.booking_code} created for {learner.full_name} "
        f"({course.name}, {lesson_type})", metadata)
    notification_service.notify_booking_event(db, booking, "booking_created")
    if booking.status == "confirmed":
        notification_service.notify_booking_event(db, booking, "booking_confirmed")
    notification_service.schedule_booking_reminders(db, booking)
    _commit_or_conflict(db)
    booking = get_booking(db, booking.id)
    _broadcast("created", booking)
    return booking


def update_booking(
    db: Session, booking: Booking, payload: BookingUpdate, actor: User,
) -> Booking:
    """PATCH booking (staff only): resources/status/details, not time."""
    if booking.status not in ACTIVE_BOOKING_STATUSES:
        raise HTTPException(
            status_code=422,
            detail=f"A {booking.status} booking cannot be edited")
    if payload.status is not None and payload.status.value not in ("scheduled", "confirmed"):
        raise HTTPException(
            status_code=422, detail="Booking status may only be scheduled or confirmed")
    changes = payload.model_dump(exclude_unset=True)
    new_instructor = booking.instructor
    new_vehicle = booking.vehicle
    if changes.get("instructor_id") and changes["instructor_id"] != booking.instructor_id:
        new_instructor = db.get(Instructor, changes["instructor_id"])
        if new_instructor is None:
            raise HTTPException(status_code=404, detail="Instructor not found")
    if changes.get("vehicle_id") and changes["vehicle_id"] != booking.vehicle_id:
        new_vehicle = db.get(Vehicle, changes["vehicle_id"])
        if new_vehicle is None:
            raise HTTPException(status_code=404, detail="Vehicle not found")

    advisory_locks(db, resource_lock_keys(
        learner_id=booking.learner_id, instructor_id=booking.instructor_id,
        vehicle_id=booking.vehicle_id)
        + resource_lock_keys(instructor_id=new_instructor.id, vehicle_id=new_vehicle.id))
    db.refresh(booking)
    if booking.status not in ACTIVE_BOOKING_STATUSES:
        raise HTTPException(status_code=422, detail="Booking is no longer active")
    override_reason = None
    if new_instructor.id != booking.instructor_id:
        override_reason = check_gender_preference(
            db, booking.learner, new_instructor,
            payload.override_preference, payload.override_reason)
    if (new_instructor.id != booking.instructor_id
            or new_vehicle.id != booking.vehicle_id):
        validate_slot(
            db, learner=booking.learner, instructor=new_instructor,
            vehicle=new_vehicle, course=booking.course,
            start_utc=booking.start_datetime, end_utc=booking.end_datetime,
            tz=school_tz(db), exclude_booking_id=booking.id)
    booking.instructor_id = new_instructor.id
    booking.vehicle_id = new_vehicle.id
    for field in ("pickup_location", "special_instructions", "payment_reference"):
        if field in changes:
            setattr(booking, field, changes[field])
    if booking.extra_lesson is not None and "payment_reference" in changes:
        booking.extra_lesson.payment_reference = changes["payment_reference"]
    became_confirmed = (
        payload.status is not None and payload.status.value == "confirmed"
        and booking.status != "confirmed")
    if payload.status is not None:
        booking.status = payload.status.value
    db.flush()
    metadata = {"fields": sorted(
        k for k in changes if k not in ("override_preference", "override_reason"))}
    if override_reason:
        metadata["preference_override_reason"] = override_reason
    record_booking_history(
        db, booking, "updated", actor,
        f"Booking {booking.booking_code} updated", metadata)
    if became_confirmed:
        notification_service.notify_booking_event(db, booking, "booking_confirmed")
    _commit_or_conflict(db)
    booking = get_booking(db, booking.id)
    _broadcast("updated", booking)
    return booking


def cancel_booking(
    db: Session, booking: Booking, payload: BookingCancel, actor: User,
) -> Booking:
    """Cancel: staff cancel outright; learner/instructor only request it."""
    assert_booking_visible(db, booking, actor)
    if booking.status not in ACTIVE_BOOKING_STATUSES:
        raise HTTPException(
            status_code=422, detail=f"A {booking.status} booking cannot be cancelled")
    if not is_staff(actor):
        booking.cancellation_requested_at = now_utc()
        booking.cancellation_request_reason = payload.reason
        booking.cancellation_requested_by = actor.id
        db.flush()
        record_booking_history(
            db, booking, "cancellation_requested", actor,
            f"Cancellation requested for booking {booking.booking_code}"
            + (f": {payload.reason}" if payload.reason else ""),
            {"reason": payload.reason})
        notification_service.notify_staff_cancellation_request(db, booking)
        db.commit()
        booking = get_booking(db, booking.id)
        _broadcast("cancellation_requested", booking)
        return booking

    advisory_locks(db, resource_lock_keys(
        learner_id=booking.learner_id, instructor_id=booking.instructor_id,
        vehicle_id=booking.vehicle_id, enrollment_id=booking.enrollment_id))
    db.refresh(booking)
    if booking.status not in ACTIVE_BOOKING_STATUSES:
        raise HTTPException(status_code=422, detail="Booking is no longer active")
    settings_row = get_scheduling_settings(db)
    hours_until = (booking.start_datetime - now_utc()).total_seconds() / 3600
    late = hours_until < float(settings_row.cancellation_threshold_hours)
    counts = bool(late and settings_row.late_cancellation_counts_as_used)
    booking.status = "cancelled"
    booking.cancellation_reason = payload.reason
    booking.cancelled_at = now_utc()
    booking.cancelled_by = actor.id
    booking.cancellation_counts_as_used = counts and booking.lesson_type == "included"
    if booking.extra_lesson is not None:
        booking.extra_lesson.status = "cancelled"
    db.flush()
    if counts:
        _record_usage(db, booking, "late_cancellation",
                      counts_as_used=booking.lesson_type == "included")
    record_booking_history(
        db, booking, "cancelled", actor,
        f"Booking {booking.booking_code} cancelled"
        + (" (late cancellation, counts as used)" if booking.cancellation_counts_as_used
           else " (late cancellation)" if late else "")
        + (f": {payload.reason}" if payload.reason else ""),
        {"reason": payload.reason, "late": late,
         "counts_as_used": booking.cancellation_counts_as_used,
         "threshold_hours": float(settings_row.cancellation_threshold_hours)})
    notification_service.cancel_booking_notifications(
        db, booking, template_keys=("booking_reminder",))
    notification_service.notify_booking_event(db, booking, "booking_cancelled")
    db.commit()
    booking = get_booking(db, booking.id)
    _broadcast("cancelled", booking)
    return booking


def reschedule_booking(
    db: Session, booking: Booking, payload: BookingReschedule, actor: User,
) -> Booking:
    """Reschedule (staff only); usage counters are untouched (no double count)."""
    if booking.status not in ACTIVE_BOOKING_STATUSES:
        raise HTTPException(
            status_code=422,
            detail=f"A {booking.status} booking cannot be rescheduled")
    new_instructor = booking.instructor
    new_vehicle = booking.vehicle
    if payload.instructor_id and payload.instructor_id != booking.instructor_id:
        new_instructor = db.get(Instructor, payload.instructor_id)
        if new_instructor is None:
            raise HTTPException(status_code=404, detail="Instructor not found")
    if payload.vehicle_id and payload.vehicle_id != booking.vehicle_id:
        new_vehicle = db.get(Vehicle, payload.vehicle_id)
        if new_vehicle is None:
            raise HTTPException(status_code=404, detail="Vehicle not found")
    advisory_locks(db, resource_lock_keys(
        learner_id=booking.learner_id, instructor_id=booking.instructor_id,
        vehicle_id=booking.vehicle_id, enrollment_id=booking.enrollment_id)
        + resource_lock_keys(instructor_id=new_instructor.id, vehicle_id=new_vehicle.id))
    db.refresh(booking)
    if booking.status not in ACTIVE_BOOKING_STATUSES:
        raise HTTPException(status_code=422, detail="Booking is no longer active")
    tz = school_tz(db)
    new_start = to_utc(payload.new_start_datetime, tz)
    new_end = new_start + timedelta(minutes=booking.lesson_duration_minutes)
    override_reason = None
    if new_instructor.id != booking.instructor_id:
        override_reason = check_gender_preference(
            db, booking.learner, new_instructor,
            payload.override_preference, payload.override_reason)
    validate_slot(
        db, learner=booking.learner, instructor=new_instructor,
        vehicle=new_vehicle, course=booking.course,
        start_utc=new_start, end_utc=new_end, tz=tz,
        exclude_booking_id=booking.id)
    old_start = booking.start_datetime
    booking.start_datetime = new_start
    booking.end_datetime = new_end
    booking.instructor_id = new_instructor.id
    booking.vehicle_id = new_vehicle.id
    booking.status = "rescheduled"
    booking.reschedule_count += 1
    booking.cancellation_requested_at = None
    booking.cancellation_request_reason = None
    booking.cancellation_requested_by = None
    if booking.extra_lesson is not None:
        booking.extra_lesson.status = "rescheduled"
    db.flush()
    metadata = {"old_start_datetime": old_start.isoformat(),
                "new_start_datetime": new_start.isoformat(),
                "reason": payload.reason}
    if override_reason:
        metadata["preference_override_reason"] = override_reason
    record_booking_history(
        db, booking, "rescheduled", actor,
        f"Booking {booking.booking_code} rescheduled to "
        f"{new_start.astimezone(tz).strftime('%d %b %Y, %I:%M %p')}"
        + (f": {payload.reason}" if payload.reason else ""), metadata)
    notification_service.cancel_booking_notifications(
        db, booking, template_keys=("booking_reminder",))
    notification_service.notify_booking_event(db, booking, "booking_rescheduled")
    notification_service.schedule_booking_reminders(db, booking)
    _commit_or_conflict(db)
    booking = get_booking(db, booking.id)
    _broadcast("rescheduled", booking)
    return booking


def _record_usage(
    db: Session, booking: Booking, kind: str, counts_as_used: bool,
) -> None:
    """Insert the booking's single LessonUsage row (unique per booking)."""
    existing = db.scalar(select(LessonUsage).where(
        LessonUsage.booking_id == booking.id))
    if existing is not None:
        return
    db.add(LessonUsage(
        booking_id=booking.id, enrollment_id=booking.enrollment_id,
        learner_id=booking.learner_id, lesson_type=booking.lesson_type,
        usage_kind=kind, counts_as_used=counts_as_used))
    db.flush()


def complete_booking(
    db: Session, booking: Booking, payload: BookingAction, actor: User,
) -> Booking:
    """Complete a lesson (staff or assigned instructor)."""
    assert_booking_visible(db, booking, actor)
    if actor.role == "learner":
        raise HTTPException(status_code=403, detail="Learners cannot complete lessons")
    if booking.status not in ACTIVE_BOOKING_STATUSES:
        raise HTTPException(
            status_code=422, detail=f"A {booking.status} booking cannot be completed")
    booking.status = "completed"
    if booking.extra_lesson is not None:
        booking.extra_lesson.status = "completed"
    db.flush()
    _record_usage(db, booking, "completed",
                  counts_as_used=booking.lesson_type == "included")
    record_booking_history(
        db, booking, "completed", actor,
        f"Booking {booking.booking_code} completed"
        + (f": {payload.reason}" if payload.reason else ""),
        {"reason": payload.reason})
    notification_service.cancel_booking_notifications(
        db, booking, template_keys=("booking_reminder",))
    db.commit()
    booking = get_booking(db, booking.id)
    _broadcast("completed", booking)
    return booking


def no_show_booking(
    db: Session, booking: Booking, payload: BookingAction, actor: User,
) -> Booking:
    """Mark no-show (staff or assigned instructor); policy may count usage."""
    assert_booking_visible(db, booking, actor)
    if actor.role == "learner":
        raise HTTPException(status_code=403, detail="Learners cannot mark no-shows")
    if booking.status not in ACTIVE_BOOKING_STATUSES:
        raise HTTPException(
            status_code=422,
            detail=f"A {booking.status} booking cannot be marked no-show")
    settings_row = get_scheduling_settings(db)
    counts = bool(settings_row.no_show_counts_as_used
                  and booking.lesson_type == "included")
    booking.status = "no_show"
    if booking.extra_lesson is not None:
        booking.extra_lesson.status = "no_show"
    db.flush()
    _record_usage(db, booking, "no_show", counts_as_used=counts)
    record_booking_history(
        db, booking, "no_show", actor,
        f"Booking {booking.booking_code} marked no-show"
        + (" (counts as used)" if counts else "")
        + (f": {payload.reason}" if payload.reason else ""),
        {"reason": payload.reason, "counts_as_used": counts})
    notification_service.cancel_booking_notifications(
        db, booking, template_keys=("booking_reminder",))
    db.commit()
    booking = get_booking(db, booking.id)
    _broadcast("no_show", booking)
    return booking


# --- availability search -----------------------------------------------------
def availability_search(
    db: Session, viewer: User, *, start: datetime | None, end: datetime | None,
    learner_id: uuid.UUID | None, enrollment_id: uuid.UUID | None,
    course_id: uuid.UUID | None, vehicle_type: str | None,
    preferred_gender: str | None,
) -> dict:
    """Instructor/vehicle availability + 15-minute slot search (max 14 days)."""
    tz = school_tz(db)
    course: Course | None = None
    learner: Learner | None = None
    if learner_id is not None:
        learner = db.get(Learner, learner_id)
        if learner is None:
            raise HTTPException(status_code=404, detail="Learner not found")
        if viewer.role == "learner" and viewer.learner_id != learner.id:
            raise HTTPException(status_code=403, detail="You can only access your own record")
    if enrollment_id is not None:
        from app.models.enrollment import Enrollment
        enrollment = db.get(Enrollment, enrollment_id)
        if enrollment is None:
            raise HTTPException(status_code=404, detail="Enrollment not found")
        course = enrollment.course
        learner = learner or enrollment.learner
    if course_id is not None:
        course = db.get(Course, course_id)
        if course is None:
            raise HTTPException(status_code=404, detail="Course not found")
    if course is None and learner is not None:
        try:
            course = resolve_enrollment(db, learner, None).course
        except HTTPException:
            course = None
    duration = course.lesson_duration_minutes if course else 45
    resolved_vehicle_type = (
        vehicle_type or (course.vehicle_type if course else "car"))
    if preferred_gender is None and learner is not None:
        from app.models.scheduling import LearnerSchedulingPreference
        preference = db.scalar(select(LearnerSchedulingPreference).where(
            LearnerSchedulingPreference.learner_id == learner.id))
        if preference is not None:
            preferred_gender = preference.preferred_instructor_gender

    range_start = to_utc(start, tz) if start else now_utc()
    range_end = to_utc(end, tz) if end else range_start + timedelta(days=7)
    if range_end <= range_start:
        range_end = range_start + timedelta(minutes=duration)
    range_end = min(range_end, range_start + timedelta(days=14))
    slot_end = range_start + timedelta(minutes=duration)

    instructors = list(db.scalars(
        select(Instructor).options(
            selectinload(Instructor.availability), selectinload(Instructor.breaks),
            selectinload(Instructor.leave))
        .where(Instructor.is_active.is_(True))
        .order_by(Instructor.full_name)).unique())
    vehicles = list(db.scalars(
        select(Vehicle).options(joinedload(Vehicle.assigned_instructor))
        .where(Vehicle.vehicle_type == resolved_vehicle_type)
        .order_by(Vehicle.registration_number)))

    # Preload active bookings in range once; slot checks are in-memory.
    range_bookings = list(db.scalars(select(Booking).where(
        Booking.status.in_(ACTIVE_BOOKING_STATUSES),
        Booking.start_datetime < range_end, Booking.end_datetime > range_start)))

    def _clashes(s: datetime, e: datetime, **ids: uuid.UUID) -> bool:
        return any(
            b.start_datetime < e and s < b.end_datetime
            and all(getattr(b, field) == value for field, value in ids.items())
            for b in range_bookings)

    def instructor_reasons(instructor: Instructor, s: datetime, e: datetime) -> list[str]:
        reasons = []
        if resolved_vehicle_type not in (instructor.vehicle_types or []):
            reasons.append(f"Not qualified for {resolved_vehicle_type} lessons")
        reasons.extend(instructor_unavailable_reasons(instructor, s, e, tz))
        if _clashes(s, e, instructor_id=instructor.id):
            reasons.append("Already has a booking at that time")
        return reasons

    def vehicle_reasons(vehicle: Vehicle, s: datetime, e: datetime) -> list[str]:
        reasons = []
        if vehicle.operational_status != "available":
            reasons.append(f"Vehicle is {vehicle.operational_status}")
        if _clashes(s, e, vehicle_id=vehicle.id):
            reasons.append("Already booked at that time")
        return reasons

    instructor_entries = []
    for instructor in instructors:
        reasons = instructor_reasons(instructor, range_start, slot_end)
        instructor_entries.append({
            "instructor": instructor_payload(db, instructor, viewer),
            "available": not reasons, "reasons": reasons})
    vehicle_entries = []
    for vehicle in vehicles:
        reasons = vehicle_reasons(vehicle, range_start, slot_end)
        vehicle_entries.append({
            "vehicle": vehicle_payload(db, vehicle),
            "available": not reasons, "reasons": reasons})

    # Slot search: 15-minute increments aligned to local quarter hours.
    slots: list[dict] = []
    cursor = range_start.astimezone(tz)
    minute = (cursor.minute // 15) * 15
    cursor = cursor.replace(minute=minute, second=0, microsecond=0)
    if cursor < range_start.astimezone(tz):
        cursor += timedelta(minutes=15)
    qualified = [i for i in instructors
                 if resolved_vehicle_type in (i.vehicle_types or [])]
    while cursor + timedelta(minutes=duration) <= range_end.astimezone(tz) \
            and len(slots) < 200:
        slot_start = cursor.astimezone(tz)
        slot_finish = slot_start + timedelta(minutes=duration)
        start_utc, finish_utc = to_utc(slot_start, tz), to_utc(slot_finish, tz)
        free_instructors = [
            i for i in qualified if not instructor_reasons(i, start_utc, finish_utc)]
        free_vehicles = [
            v for v in vehicles if not vehicle_reasons(v, start_utc, finish_utc)]
        learner_free = learner is None or not _clashes(
            start_utc, finish_utc, learner_id=learner.id)
        if free_instructors and free_vehicles and learner_free:
            matches = (
                preferred_gender is None
                or any(i.gender == preferred_gender for i in free_instructors))
            slots.append({
                "start_datetime": start_utc,
                "end_datetime": finish_utc,
                "instructor_ids": [str(i.id) for i in free_instructors],
                "vehicle_ids": [str(v.id) for v in free_vehicles],
                "matches_preference": matches,
                "preference_note": (
                    None if matches or preferred_gender is None else
                    f"No {preferred_gender} instructor is available at this time; "
                    "booking would need a preference override"),
            })
        cursor += timedelta(minutes=15)

    preference_warning = None
    if preferred_gender:
        matching_now = any(
            entry["available"] and entry["instructor"]["gender"] == preferred_gender
            for entry in instructor_entries) if is_staff(viewer) else any(
            s["matches_preference"] and s["start_datetime"] <= range_start < s["end_datetime"]
            for s in slots)
        if not matching_now:
            preference_warning = (
                f"No {preferred_gender} instructor is available at the requested "
                "time. The learner's preference will not be substituted silently; "
                "pick an alternative slot or book with an explicit override.")
    requested_available = any(
        s["start_datetime"] <= range_start < s["end_datetime"] for s in slots)
    if preference_warning:
        alternatives = [s for s in slots if s["matches_preference"]][:10]
    elif not requested_available:
        alternatives = slots[:10]
    else:
        alternatives = []
    return {
        "start_datetime": range_start,
        "end_datetime": range_end,
        "lesson_duration_minutes": duration,
        "course_id": str(course.id) if course else None,
        "vehicle_type": resolved_vehicle_type,
        "instructors": instructor_entries,
        "vehicles": vehicle_entries,
        "slots": slots,
        "preference_warning": preference_warning,
        "alternative_slots": alternatives,
    }
