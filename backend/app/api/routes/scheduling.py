"""Learner scheduling, dashboard/settings, notifications, WebSocket."""
import logging
import uuid
from datetime import datetime, time, timedelta

import jwt
from fastapi import (
    APIRouter, Body, Depends, HTTPException, Query, WebSocket,
    WebSocketDisconnect,
)
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, get_db
from app.core.dependencies import get_current_user, require_owner, require_staff
from app.core.security import decode_access_token
from app.models.enrollment import Enrollment
from app.models.learner import Learner
from app.models.scheduling import (
    ACTIVE_BOOKING_STATUSES, Booking, Instructor, LearnerSchedulingPreference,
    Notification, NotificationTemplate, Vehicle,
)
from app.models.user import User
from app.repositories import scheduling_repository
from app.schemas.common import Page
from app.schemas.scheduling import (
    BookingOut, LessonBalanceOut, NotificationOut, NotificationPatch,
    NotificationTemplateIn, NotificationTemplateOut, PreferencesIn,
    PreferencesOut, SchedulingSettingsOut, SchedulingSettingsUpdate,
)
from app.services import notification_service
from app.services.scheduling_common import (
    booking_payload, get_scheduling_settings, instructor_for_user, is_staff,
    lesson_balance, now_utc, resolve_enrollment, school_tz,
)
from app.services.ws_manager import manager as ws_manager
from app.utils.audit import record_audit
from app.utils.pagination import list_envelope, paginate

logger = logging.getLogger("fastdrive.scheduling")
router = APIRouter(tags=["scheduling"])


def _learner_or_404(db: Session, learner_id: uuid.UUID) -> Learner:
    learner = db.get(Learner, learner_id)
    if learner is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    return learner


def _assert_learner_access(
    db: Session, learner_id: uuid.UUID, user: User, *, instructor_ok: bool = False,
) -> None:
    """Staff all; learner own only; instructor only assigned learners."""
    if is_staff(user):
        return
    if user.role == "learner" and user.learner_id == learner_id:
        return
    if instructor_ok and user.role == "instructor":
        instructor = instructor_for_user(db, user)
        if instructor is not None and db.scalar(select(Booking.id).where(
                Booking.instructor_id == instructor.id,
                Booking.learner_id == learner_id)) is not None:
            return
    raise HTTPException(
        status_code=403, detail="You do not have permission to perform this action")


@router.get("/learners/{learner_id}/schedule", response_model=Page[BookingOut])
def learner_schedule(
    learner_id: uuid.UUID,
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    status_filter: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """A learner's bookings (staff, the learner, or assigned instructor)."""
    _learner_or_404(db, learner_id)
    _assert_learner_access(db, learner_id, current_user, instructor_ok=True)
    statement = scheduling_repository.bookings_statement(
        db, current_user, start_datetime=start_datetime,
        end_datetime=end_datetime, learner_id=learner_id, status=status_filter)
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope([booking_payload(r) for r in rows], total, page, page_size)


@router.get("/learners/{learner_id}/lessons", response_model=Page[BookingOut])
def learner_lessons(
    learner_id: uuid.UUID,
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    status_filter: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Alias of the learner schedule (lessons are bookings)."""
    return learner_schedule(
        learner_id, start_datetime, end_datetime, status_filter,
        page, page_size, db, current_user)


@router.get("/learners/{learner_id}/lesson-balance", response_model=LessonBalanceOut)
def learner_lesson_balance(
    learner_id: uuid.UUID,
    enrollment_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Derived lesson counters for a learner's enrollment."""
    learner = _learner_or_404(db, learner_id)
    _assert_learner_access(db, learner_id, current_user)
    if enrollment_id is not None:
        enrollment = db.get(Enrollment, enrollment_id)
        if enrollment is None:
            raise HTTPException(status_code=404, detail="Enrollment not found")
        if enrollment.learner_id != learner.id:
            raise HTTPException(
                status_code=422, detail="Enrollment does not belong to this learner")
    else:
        # Balance is readable even before confirmation if unambiguous.
        enrollments = list(db.scalars(select(Enrollment).where(
            Enrollment.learner_id == learner.id,
            Enrollment.status != "cancelled")))
        confirmed = [e for e in enrollments if e.status == "confirmed"]
        if len(confirmed) == 1:
            enrollment = confirmed[0]
        elif len(enrollments) == 1:
            enrollment = enrollments[0]
        elif not enrollments:
            raise HTTPException(
                status_code=422, detail="Learner has no enrollment")
        else:
            enrollment = resolve_enrollment(db, learner, None)
    return lesson_balance(db, enrollment)


def _preferences_payload(
    preference: LearnerSchedulingPreference | None, learner_id: uuid.UUID,
    viewer: User,
) -> dict:
    staff = is_staff(viewer)
    if preference is None:
        return {
            "learner_id": learner_id, "preferred_days": [],
            "preferred_time_ranges": [], "pickup_location": None,
            "preferred_instructor_gender": None, "special_notes": None,
            "updated_at": None,
        }
    return {
        "learner_id": learner_id,
        "preferred_days": list(preference.preferred_days or []),
        "preferred_time_ranges": list(preference.preferred_time_ranges or []),
        "pickup_location": preference.pickup_location,
        # Sensitive fields are staff-only in learner/instructor responses.
        "preferred_instructor_gender": (
            preference.preferred_instructor_gender if staff else None),
        "special_notes": preference.special_notes if staff else None,
        "updated_at": preference.updated_at,
    }


@router.get("/learners/{learner_id}/preferences", response_model=PreferencesOut)
def get_preferences(
    learner_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Scheduling preferences (instructor: no access)."""
    _learner_or_404(db, learner_id)
    _assert_learner_access(db, learner_id, current_user)
    preference = db.scalar(select(LearnerSchedulingPreference).where(
        LearnerSchedulingPreference.learner_id == learner_id))
    return _preferences_payload(preference, learner_id, current_user)


@router.put("/learners/{learner_id}/preferences", response_model=PreferencesOut)
def put_preferences(
    learner_id: uuid.UUID, payload: PreferencesIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Create/replace preferences. Learners may edit their own
    non-sensitive fields; gender preference/notes are staff-set."""
    _learner_or_404(db, learner_id)
    _assert_learner_access(db, learner_id, current_user)
    preference = db.scalar(select(LearnerSchedulingPreference).where(
        LearnerSchedulingPreference.learner_id == learner_id))
    if preference is None:
        preference = LearnerSchedulingPreference(learner_id=learner_id)
        db.add(preference)
    preference.preferred_days = payload.preferred_days
    preference.preferred_time_ranges = [
        {"start_time": r.start_time.isoformat(), "end_time": r.end_time.isoformat()}
        for r in payload.preferred_time_ranges]
    preference.pickup_location = payload.pickup_location
    if is_staff(current_user):
        preference.preferred_instructor_gender = (
            payload.preferred_instructor_gender.value
            if payload.preferred_instructor_gender else None)
        preference.special_notes = payload.special_notes
    db.flush()
    record_audit(db, current_user.id, "learner.preferences_updated", "learner",
                 learner_id, "Scheduling preferences updated")
    db.commit()
    db.refresh(preference)
    return _preferences_payload(preference, learner_id, current_user)


# --- dashboard + settings ----------------------------------------------------
@router.get("/scheduling/dashboard")
def scheduling_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Scheduling counts + today/upcoming bookings (staff; instructor scoped)."""
    if current_user.role == "learner":
        raise HTTPException(
            status_code=403, detail="You do not have permission to perform this action")
    tz = school_tz(db)
    now = now_utc()
    today_start = datetime.combine(now.astimezone(tz).date(), time.min, tzinfo=tz)
    today_end = today_start + timedelta(days=1)
    scope_instructor_id = None
    if current_user.role == "instructor":
        instructor = instructor_for_user(db, current_user)
        scope_instructor_id = instructor.id if instructor else uuid.uuid4()

    def count(*conditions) -> int:
        statement = select(func.count()).select_from(Booking).where(*conditions)
        if scope_instructor_id is not None:
            statement = statement.where(Booking.instructor_id == scope_instructor_id)
        return db.scalar(statement) or 0

    active = Booking.status.in_(ACTIVE_BOOKING_STATUSES)
    today_statement = scheduling_repository.bookings_statement(
        db, current_user, start_datetime=today_start, end_datetime=today_end)
    today_rows = [r for r in db.scalars(today_statement)
                  if r.status in ACTIVE_BOOKING_STATUSES]
    upcoming_statement = scheduling_repository.bookings_statement(
        db, current_user, start_datetime=now)
    upcoming_rows = [r for r in db.scalars(upcoming_statement.limit(50))
                     if r.status in ACTIVE_BOOKING_STATUSES][:20]
    # Conflicts needing attention: pending cancellation requests + active
    # bookings whose instructor is now on approved leave / vehicle down.
    attention = count(active, Booking.cancellation_requested_at.is_not(None))
    return {
        "today_lessons": count(
            active, Booking.start_datetime >= today_start,
            Booking.start_datetime < today_end),
        "upcoming_lessons": count(active, Booking.end_datetime >= now),
        "available_instructors": db.scalar(select(func.count()).select_from(
            Instructor).where(Instructor.is_active.is_(True))) or 0,
        "available_vehicles": db.scalar(select(func.count()).select_from(
            Vehicle).where(Vehicle.operational_status == "available")) or 0,
        "pending_confirmations": count(Booking.status == "scheduled",
                                       Booking.end_datetime >= now),
        "cancelled_lessons": count(Booking.status == "cancelled"),
        "rescheduled_lessons": count(Booking.status == "rescheduled"),
        "conflicts_requiring_attention": attention,
        "today_bookings": [booking_payload(r) for r in today_rows],
        "upcoming_bookings": [booking_payload(r) for r in upcoming_rows],
    }


def _settings_payload(db: Session) -> dict:
    row = get_scheduling_settings(db)
    return {
        "timezone": row.timezone,
        "cancellation_threshold_hours": float(row.cancellation_threshold_hours),
        "late_cancellation_counts_as_used": row.late_cancellation_counts_as_used,
        "no_show_counts_as_used": row.no_show_counts_as_used,
        "reminder_hours": [float(h) for h in (row.reminder_hours or [])],
        "external_notifications_enabled":
            notification_service.external_notifications_enabled(),
    }


@router.get("/scheduling/settings", response_model=SchedulingSettingsOut)
def get_settings(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict:
    """Scheduling policy (readable by any authenticated role)."""
    payload = _settings_payload(db)
    db.commit()  # persist defaults if just created
    return payload


@router.patch("/scheduling/settings", response_model=SchedulingSettingsOut)
def update_settings(
    payload: SchedulingSettingsUpdate, db: Session = Depends(get_db),
    actor: User = Depends(require_owner),
) -> dict:
    """Update scheduling policy (owner only)."""
    row = get_scheduling_settings(db)
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        if value is not None:
            setattr(row, field, value)
    db.flush()
    record_audit(db, actor.id, "scheduling.settings_updated", "scheduling_settings",
                 row.id, "Scheduling settings updated",
                 {"fields": sorted(changes.keys())})
    db.commit()
    return _settings_payload(db)


# --- notifications -----------------------------------------------------------
def _notification_scope(statement, db: Session, user: User):
    if is_staff(user):
        return statement
    conditions = [Notification.recipient_user_id == user.id]
    if user.role == "learner" and user.learner_id:
        conditions.append(Notification.recipient_learner_id == user.learner_id)
    if user.role == "instructor":
        instructor = instructor_for_user(db, user)
        if instructor is not None:
            conditions.append(
                Notification.recipient_instructor_id == instructor.id)
    from sqlalchemy import or_
    return statement.where(or_(*conditions))


@router.get("/notifications", response_model=Page[NotificationOut])
def list_notifications(
    status_filter: str | None = Query(None, alias="status"),
    channel: str | None = None,
    booking_id: uuid.UUID | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Notifications scoped to the caller (staff see all)."""
    statement = _notification_scope(
        select(Notification).order_by(Notification.created_at.desc()),
        db, current_user)
    if status_filter:
        statement = statement.where(Notification.status == status_filter)
    if channel:
        statement = statement.where(Notification.channel == channel)
    if booking_id:
        statement = statement.where(Notification.booking_id == booking_id)
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope(rows, total, page, page_size)


def _notification_or_404(
    db: Session, notification_id: uuid.UUID, user: User,
) -> Notification:
    notification = db.get(Notification, notification_id)
    if notification is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    if not is_staff(user):
        visible = _notification_scope(
            select(Notification).where(Notification.id == notification_id),
            db, user)
        if db.scalar(visible) is None:
            raise HTTPException(
                status_code=403,
                detail="You do not have permission to perform this action")
    return notification


@router.patch("/notifications/{notification_id}", response_model=NotificationOut)
def patch_notification(
    notification_id: uuid.UUID, payload: NotificationPatch,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Notification:
    """Mark read (owner of the notification or staff); cancel/retry staff."""
    notification = _notification_or_404(db, notification_id, current_user)
    action = payload.action or (
        "read" if payload.status == "read"
        else "cancel" if payload.status == "cancelled" else None)
    if action == "read":
        if notification.channel != "in_app":
            raise HTTPException(
                status_code=422, detail="Only in-app notifications can be marked read")
        notification.status = "read"
        notification.read_at = now_utc()
        db.commit()
        db.refresh(notification)
        return notification
    if action in ("cancel", "retry"):
        if not is_staff(current_user):
            raise HTTPException(
                status_code=403,
                detail="You do not have permission to perform this action")
        if action == "cancel":
            if notification.status not in ("scheduled", "pending", "failed"):
                raise HTTPException(
                    status_code=422,
                    detail=f"A {notification.status} notification cannot be cancelled")
            notification.status = "cancelled"
            db.commit()
            db.refresh(notification)
            return notification
        return notification_service.retry_notification(db, notification)
    raise HTTPException(
        status_code=422, detail="action must be one of read, cancel, retry")


@router.post("/notifications/{notification_id}/retry",
             response_model=NotificationOut)
def retry_notification(
    notification_id: uuid.UUID, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> Notification:
    """Retry a failed/mock notification (staff)."""
    notification = _notification_or_404(db, notification_id, actor)
    if notification.status not in ("failed", "mock_not_sent", "cancelled"):
        raise HTTPException(
            status_code=422,
            detail=f"A {notification.status} notification cannot be retried")
    return notification_service.retry_notification(db, notification)


@router.get("/notification-templates")
def list_templates(
    db: Session = Depends(get_db), _: User = Depends(require_staff),
) -> dict:
    """Editable notification templates (staff)."""
    notification_service.ensure_default_templates(db)
    db.commit()
    rows = list(db.scalars(select(NotificationTemplate).order_by(
        NotificationTemplate.template_key, NotificationTemplate.channel)))
    return {"items": [NotificationTemplateOut.model_validate(r) for r in rows]}


@router.put("/notification-templates")
def put_templates(
    payload: dict | list = Body(...),
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Upsert templates. Accepts {items:[...]}, a list, or one template."""
    if isinstance(payload, dict) and "items" in payload:
        items = payload["items"]
    elif isinstance(payload, list):
        items = payload
    else:
        items = [payload]
    parsed = [NotificationTemplateIn.model_validate(item) for item in items]
    for item in parsed:
        row = db.scalar(select(NotificationTemplate).where(
            NotificationTemplate.template_key == item.template_key,
            NotificationTemplate.channel == item.channel.value))
        if row is None:
            row = NotificationTemplate(
                template_key=item.template_key, channel=item.channel.value,
                subject_template=item.subject_template,
                body_template=item.body_template, is_active=item.is_active)
            db.add(row)
        else:
            row.subject_template = item.subject_template
            row.body_template = item.body_template
            row.is_active = item.is_active
    db.flush()
    record_audit(db, actor.id, "notification_templates.updated",
                 "notification_template", None,
                 f"{len(parsed)} notification template(s) updated")
    db.commit()
    return list_templates(db, actor)


# --- WebSocket ---------------------------------------------------------------
@router.websocket("/ws/schedule")
async def schedule_websocket(websocket: WebSocket, token: str = "") -> None:
    """Authenticated, permission-filtered schedule change stream."""
    user: User | None = None
    instructor_id: uuid.UUID | None = None
    if token:
        try:
            payload = decode_access_token(token)
            user_id = uuid.UUID(payload["sub"])
        except (jwt.PyJWTError, KeyError, ValueError):
            user_id = None
        if user_id is not None:
            with SessionLocal() as db:
                candidate = db.get(User, user_id)
                if candidate is not None and candidate.is_active:
                    user = candidate
                    db.expunge(user)
                    if user.role == "instructor":
                        instructor = instructor_for_user(db, user)
                        instructor_id = instructor.id if instructor else None
    if user is None:
        await websocket.close(code=4401)
        return
    await websocket.accept()
    connection = ws_manager.connect(
        websocket, user.role, user.learner_id, instructor_id)
    try:
        await websocket.send_json({"type": "connected"})
        while True:
            message = await websocket.receive_text()
            if message.strip().lower() == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        ws_manager.disconnect(connection)
        logger.info("schedule websocket closed for %s", user.email)
