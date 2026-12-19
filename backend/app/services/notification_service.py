"""Notifications: in-app delivery + external provider interface.

In-app notifications are real. Email/WhatsApp/SMS go through a provider
interface; the only implemented provider is a mock that records deliveries
as ``mock_not_sent`` — external messages are never claimed as sent until a
real provider is configured and implemented. Processing is done by an
in-process APScheduler job (see app.main lifespan) calling
:func:`process_due_notifications`; there is no Redis queue.
"""
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings as app_settings
from app.models.scheduling import (
    Booking, Notification, NotificationTemplate,
)
from app.models.user import User
from app.services.scheduling_common import get_scheduling_settings, now_utc, school_tz

logger = logging.getLogger("fastdrive.notifications")

EXTERNAL_CHANNELS = ("email", "whatsapp", "sms")

# Default editable templates, seeded into notification_templates and used as
# fallback when a row is missing/inactive. Placeholders: {learner_name},
# {instructor_name}, {vehicle_registration}, {course_name}, {booking_code},
# {start_datetime}, {school_name}.
DEFAULT_TEMPLATES: dict[tuple[str, str], tuple[str, str]] = {}
_EVENTS = {
    "booking_created": ("Lesson booked",
                        "Hi {learner_name}, your {course_name} lesson {booking_code} "
                        "with {instructor_name} ({vehicle_registration}) is booked "
                        "for {start_datetime}."),
    "booking_confirmed": ("Lesson confirmed",
                          "Hi {learner_name}, your {course_name} lesson {booking_code} "
                          "with {instructor_name} on {start_datetime} is confirmed."),
    "booking_rescheduled": ("Lesson rescheduled",
                            "Hi {learner_name}, your lesson {booking_code} has been "
                            "rescheduled to {start_datetime} with {instructor_name} "
                            "({vehicle_registration})."),
    "booking_cancelled": ("Lesson cancelled",
                          "Hi {learner_name}, your lesson {booking_code} scheduled "
                          "for {start_datetime} has been cancelled."),
    "booking_reminder": ("Lesson reminder",
                         "Hi {learner_name}, reminder: your {course_name} lesson "
                         "{booking_code} with {instructor_name} "
                         "({vehicle_registration}) is at {start_datetime}."),
    "cancellation_requested": ("Cancellation requested",
                              "A cancellation was requested for lesson "
                              "{booking_code} ({learner_name}, {start_datetime})."),
}
for _key, (_subject, _body) in _EVENTS.items():
    for _channel in ("in_app", "email", "whatsapp", "sms"):
        DEFAULT_TEMPLATES[(_key, _channel)] = (_subject, _body)


def ensure_default_templates(db: Session) -> None:
    """Insert any missing default templates (never overwrites edits)."""
    existing = {
        (t.template_key, t.channel)
        for t in db.scalars(select(NotificationTemplate))
    }
    for (key, channel), (subject, body) in DEFAULT_TEMPLATES.items():
        if (key, channel) not in existing:
            db.add(NotificationTemplate(
                template_key=key, channel=channel,
                subject_template=subject, body_template=body, is_active=True))
    db.flush()


def _render(template: str, context: dict) -> str:
    """Substitute {placeholders}; unknown placeholders are left as-is."""
    def replace(match: re.Match) -> str:
        return str(context.get(match.group(1), match.group(0)))
    return re.sub(r"\{(\w+)\}", replace, template)


def _template_for(db: Session, key: str, channel: str) -> tuple[str, str] | None:
    row = db.scalar(select(NotificationTemplate).where(
        NotificationTemplate.template_key == key,
        NotificationTemplate.channel == channel))
    if row is not None:
        if not row.is_active:
            return None  # owner disabled this template/channel
        return row.subject_template, row.body_template
    return DEFAULT_TEMPLATES.get((key, channel))


def booking_context(booking: Booking, tz: ZoneInfo) -> dict:
    """Template placeholder values for a booking."""
    local_start = booking.start_datetime.astimezone(tz)
    return {
        "learner_name": booking.learner.full_name,
        "instructor_name": booking.instructor.full_name,
        "vehicle_registration": booking.vehicle.registration_number,
        "course_name": booking.course.name,
        "booking_code": booking.booking_code,
        "start_datetime": local_start.strftime("%d %b %Y, %I:%M %p"),
        "school_name": "FirstGear Driving School",
    }


def _add_notification(
    db: Session, *, dedupe_key: str, channel: str, template_key: str,
    title: str, body: str, scheduled_for: datetime,
    booking_id: uuid.UUID | None = None,
    recipient_user_id: uuid.UUID | None = None,
    recipient_learner_id: uuid.UUID | None = None,
    recipient_instructor_id: uuid.UUID | None = None,
    recipient_address: str | None = None,
    metadata: dict | None = None,
) -> Notification | None:
    """Insert a notification unless its dedupe key already exists."""
    if db.scalar(select(Notification.id).where(
            Notification.dedupe_key == dedupe_key)) is not None:
        return None
    notification = Notification(
        dedupe_key=dedupe_key, channel=channel, template_key=template_key,
        title=title, body=body, scheduled_for=scheduled_for,
        status="scheduled" if scheduled_for > now_utc() else "pending",
        booking_id=booking_id, recipient_user_id=recipient_user_id,
        recipient_learner_id=recipient_learner_id,
        recipient_instructor_id=recipient_instructor_id,
        recipient_address=recipient_address, metadata_json=metadata or {},
    )
    db.add(notification)
    db.flush()
    return notification


def _learner_channels(booking: Booking) -> list[tuple[str, str | None]]:
    """Channels reachable for the learner: in-app always, external if known."""
    learner = booking.learner
    channels: list[tuple[str, str | None]] = [("in_app", None)]
    if learner.email:
        channels.append(("email", learner.email))
    if learner.phone_number:
        channels.append(("whatsapp", learner.phone_number))
        channels.append(("sms", learner.phone_number))
    return channels


def notify_booking_event(
    db: Session, booking: Booking, event: str,
    scheduled_for: datetime | None = None, dedupe_suffix: str = "",
) -> list[Notification]:
    """Create learner (+ instructor in-app) notifications for a booking event.

    ``event`` is a template key, e.g. ``booking_created``. Dedupe keys make
    repeated calls for the same event/start time harmless.
    """
    tz = school_tz(db)
    context = booking_context(booking, tz)
    when = scheduled_for or now_utc()
    created: list[Notification] = []
    start_key = booking.start_datetime.astimezone(timezone.utc).isoformat()
    for channel, address in _learner_channels(booking):
        template = _template_for(db, event, channel)
        if template is None:
            continue
        notification = _add_notification(
            db,
            dedupe_key=f"{booking.id}:{event}:{channel}:learner:{start_key}{dedupe_suffix}",
            channel=channel, template_key=event,
            title=_render(template[0], context), body=_render(template[1], context),
            scheduled_for=when, booking_id=booking.id,
            recipient_learner_id=booking.learner_id,
            recipient_address=address,
            metadata={"event": event},
        )
        if notification:
            created.append(notification)
    # Instructor gets an in-app copy when linked to a login.
    if booking.instructor.user_id:
        template = _template_for(db, event, "in_app")
        if template is not None:
            notification = _add_notification(
                db,
                dedupe_key=f"{booking.id}:{event}:in_app:instructor:{start_key}{dedupe_suffix}",
                channel="in_app", template_key=event,
                title=_render(template[0], context),
                body=_render(template[1], context),
                scheduled_for=when, booking_id=booking.id,
                recipient_user_id=booking.instructor.user_id,
                recipient_instructor_id=booking.instructor_id,
                metadata={"event": event},
            )
            if notification:
                created.append(notification)
    return created


def schedule_booking_reminders(db: Session, booking: Booking) -> list[Notification]:
    """Schedule reminder notifications per settings (default 24h and 2h)."""
    settings_row = get_scheduling_settings(db)
    created: list[Notification] = []
    now = now_utc()
    for hours in settings_row.reminder_hours or []:
        when = booking.start_datetime - timedelta(hours=float(hours))
        if booking.start_datetime <= now:
            continue  # lesson already started/past: no reminders
        created.extend(notify_booking_event(
            db, booking, "booking_reminder",
            scheduled_for=max(when, now), dedupe_suffix=f":reminder-{hours}h"))
    return created


def cancel_booking_notifications(
    db: Session, booking: Booking, template_keys: tuple[str, ...] | None = None,
) -> int:
    """Cancel not-yet-delivered notifications for a booking."""
    statement = select(Notification).where(
        Notification.booking_id == booking.id,
        Notification.status.in_(("scheduled", "pending")),
    )
    if template_keys:
        statement = statement.where(Notification.template_key.in_(template_keys))
    rows = list(db.scalars(statement))
    for row in rows:
        row.status = "cancelled"
    db.flush()
    return len(rows)


def notify_staff_cancellation_request(db: Session, booking: Booking) -> None:
    """In-app alert to every active owner/office-staff user."""
    tz = school_tz(db)
    context = booking_context(booking, tz)
    template = _template_for(db, "cancellation_requested", "in_app")
    if template is None:
        return
    staff = list(db.scalars(select(User).where(
        User.role.in_(("owner", "office_staff")), User.is_active.is_(True))))
    requested_key = (
        booking.cancellation_requested_at.isoformat()
        if booking.cancellation_requested_at else "now")
    for user in staff:
        _add_notification(
            db,
            dedupe_key=f"{booking.id}:cancellation_requested:in_app:staff:"
                       f"{user.id}:{requested_key}",
            channel="in_app", template_key="cancellation_requested",
            title=_render(template[0], context),
            body=_render(template[1], context),
            scheduled_for=now_utc(), booking_id=booking.id,
            recipient_user_id=user.id, metadata={"event": "cancellation_requested"},
        )


# --- external provider interface -------------------------------------------
class MockNotificationProvider:
    """Placeholder external provider: records, never sends.

    Real email/WhatsApp/SMS providers plug in here once credentials are
    configured (SMTP_*, WHATSAPP_*, SMS_* env vars). Until then every
    external delivery ends as ``mock_not_sent``.
    """

    name = "mock"

    def send(self, notification: Notification) -> str:
        """Return the resulting delivery status (never ``sent``)."""
        logger.info(
            "mock notification %s channel=%s to=%s (not sent)",
            notification.id, notification.channel, notification.recipient_address)
        return "mock_not_sent"


def get_external_provider() -> MockNotificationProvider:
    """Provider for external channels (mock unless implemented+configured)."""
    # NOTIFICATION_PROVIDER is reserved for future real providers; anything
    # other than an implemented provider safely falls back to mock.
    if app_settings.notification_provider != "mock":
        logger.warning(
            "NOTIFICATION_PROVIDER=%r has no implementation; using mock",
            app_settings.notification_provider)
    return MockNotificationProvider()


def external_notifications_enabled() -> bool:
    """True only when a real provider is implemented and configured."""
    return False


def process_due_notifications(
    db: Session, now: datetime | None = None, limit: int = 200,
) -> dict:
    """Deliver due notifications: in-app -> sent, external -> provider.

    Testable service function; the APScheduler job calls it periodically.
    Failures are recorded with ``failure_reason`` and can be retried.
    """
    moment = now or now_utc()
    due = list(db.scalars(
        select(Notification)
        .where(Notification.status.in_(("scheduled", "pending")),
               Notification.scheduled_for <= moment)
        .order_by(Notification.scheduled_for)
        .limit(limit)
        .with_for_update(skip_locked=True)
    ))
    provider = get_external_provider()
    counts = {"processed": 0, "sent": 0, "mock_not_sent": 0, "failed": 0}
    for notification in due:
        counts["processed"] += 1
        try:
            if notification.channel == "in_app":
                notification.status = "sent"
                notification.sent_at = moment
                counts["sent"] += 1
            else:
                result = provider.send(notification)
                notification.status = result
                if result == "sent":
                    notification.sent_at = moment
                    counts["sent"] += 1
                else:
                    counts["mock_not_sent"] += 1
            notification.failure_reason = None
        except Exception as exc:  # provider failure: record, allow retry
            notification.status = "failed"
            notification.failure_reason = str(exc)[:1000]
            notification.retry_count += 1
            counts["failed"] += 1
            logger.exception("notification %s delivery failed", notification.id)
    db.commit()
    if counts["processed"]:
        logger.info("processed due notifications: %s", counts)
    return counts


def retry_notification(db: Session, notification: Notification) -> Notification:
    """Requeue a failed/mock notification and process it immediately."""
    notification.status = "pending"
    notification.scheduled_for = now_utc()
    notification.retry_count += 1
    notification.failure_reason = None
    db.flush()
    process_due_notifications(db)
    db.refresh(notification)
    return notification
