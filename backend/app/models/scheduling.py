"""V2 scheduling models: instructors, vehicles, bookings, notifications.

Datetimes are stored in UTC (``DateTime(timezone=True)``); recurring
availability/break times are wall-clock times in the school timezone
(``SCHOOL_TIMEZONE``, default Asia/Kolkata). Weekday: Monday=0..Sunday=6.

Conflict protection is layered (see alembic 0002 + scheduling_service):
1. PostgreSQL exclusion constraints (tstzrange + btree_gist) on active
   bookings per learner/instructor/vehicle, when the extension is available.
2. Transaction advisory locks in the booking service, always taken in a
   deterministic order, so concurrent create/reschedule/edit attempts
   serialise and exactly one succeeds (the rest get a 409 naming the
   resource). This layer works even where btree_gist cannot be installed.
"""
import uuid
from datetime import date, datetime, time
from typing import TYPE_CHECKING

from sqlalchemy import (
    JSON, Boolean, CheckConstraint, Date, DateTime, Float, ForeignKey, Index,
    Integer, String, Text, Time, UniqueConstraint, Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enquiry import _enum
from app.models.enums import (
    BookingStatus, Gender, LeaveApprovalStatus, LessonType,
    NotificationChannel, NotificationStatus, VehicleStatus, VehicleType,
)

if TYPE_CHECKING:
    from app.models.course import Course
    from app.models.enrollment import Enrollment
    from app.models.learner import Learner
    from app.models.user import User

# Statuses that occupy learner/instructor/vehicle time.
ACTIVE_BOOKING_STATUSES = (
    BookingStatus.scheduled.value,
    BookingStatus.confirmed.value,
    BookingStatus.rescheduled.value,
)
# Stored manual vehicle states (``booked`` is derived for display only).
OPERATIONAL_VEHICLE_STATUSES = (
    VehicleStatus.available.value,
    VehicleStatus.under_maintenance.value,
    VehicleStatus.out_of_service.value,
    VehicleStatus.inactive.value,
)


class Instructor(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Driving instructor; optionally linked to a login via ``user_id``."""

    __tablename__ = "instructors"

    instructor_code: Mapped[str] = mapped_column(
        String(20), unique=True, index=True, nullable=False)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), unique=True, nullable=True)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    contact_number: Mapped[str | None] = mapped_column(String(20), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Private: only owner/office_staff payloads expose gender.
    gender: Mapped[str | None] = mapped_column(_enum(Gender, "gender"), nullable=True)
    qualification: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Vehicle types this instructor is qualified to teach, e.g. ["car"].
    vehicle_types: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)

    user: Mapped["User | None"] = relationship("User", foreign_keys=[user_id])
    availability: Mapped[list["InstructorAvailability"]] = relationship(
        "InstructorAvailability", back_populates="instructor",
        cascade="all, delete-orphan", order_by="InstructorAvailability.weekday")
    breaks: Mapped[list["InstructorBreak"]] = relationship(
        "InstructorBreak", back_populates="instructor", cascade="all, delete-orphan")
    leave: Mapped[list["InstructorLeave"]] = relationship(
        "InstructorLeave", back_populates="instructor", cascade="all, delete-orphan")
    bookings: Mapped[list["Booking"]] = relationship(
        "Booking", back_populates="instructor")
    assigned_vehicles: Mapped[list["Vehicle"]] = relationship(
        "Vehicle", back_populates="assigned_instructor")


class InstructorAvailability(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Recurring weekly working window (school-timezone wall clock)."""

    __tablename__ = "instructor_availability"
    __table_args__ = (
        UniqueConstraint("instructor_id", "weekday", "start_time",
                         name="uq_instructor_availability_slot"),
        CheckConstraint("weekday >= 0 AND weekday <= 6", name="ck_availability_weekday"),
        CheckConstraint("end_time > start_time", name="ck_availability_time_order"),
    )

    instructor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("instructors.id", ondelete="CASCADE"), nullable=False, index=True)
    weekday: Mapped[int] = mapped_column(Integer, nullable=False)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    instructor: Mapped[Instructor] = relationship("Instructor", back_populates="availability")


class InstructorBreak(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Break window: recurring by weekday XOR one specific date."""

    __tablename__ = "instructor_breaks"
    __table_args__ = (
        CheckConstraint(
            "(weekday IS NULL) <> (break_date IS NULL)", name="ck_break_weekday_xor_date"),
        CheckConstraint("weekday IS NULL OR (weekday >= 0 AND weekday <= 6)",
                        name="ck_break_weekday"),
        CheckConstraint("end_time > start_time", name="ck_break_time_order"),
    )

    instructor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("instructors.id", ondelete="CASCADE"), nullable=False, index=True)
    weekday: Mapped[int | None] = mapped_column(Integer, nullable=True)
    break_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)

    instructor: Mapped[Instructor] = relationship("Instructor", back_populates="breaks")


class InstructorLeave(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Leave period; only ``approved`` leave blocks bookings."""

    __tablename__ = "instructor_leave"
    __table_args__ = (
        CheckConstraint("end_datetime > start_datetime", name="ck_leave_time_order"),
        Index("ix_instructor_leave_range", "instructor_id", "start_datetime", "end_datetime"),
    )

    instructor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("instructors.id", ondelete="CASCADE"), nullable=False, index=True)
    start_datetime: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_datetime: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    approval_status: Mapped[str] = mapped_column(
        _enum(LeaveApprovalStatus, "leave_approval_status"),
        default=LeaveApprovalStatus.pending.value, nullable=False, index=True)

    instructor: Mapped[Instructor] = relationship("Instructor", back_populates="leave")


class Vehicle(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Fleet vehicle. ``operational_status`` is the stored manual state;
    the display status ``booked`` is derived from active bookings."""

    __tablename__ = "vehicles"

    vehicle_code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    registration_number: Mapped[str] = mapped_column(
        String(50), unique=True, index=True, nullable=False)
    vehicle_type: Mapped[str] = mapped_column(
        _enum(VehicleType, "vehicle_type"), nullable=False, index=True)
    model: Mapped[str | None] = mapped_column(String(255), nullable=True)
    transmission_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    assigned_instructor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("instructors.id", ondelete="SET NULL"), nullable=True, index=True)
    operational_status: Mapped[str] = mapped_column(
        _enum(VehicleStatus, "vehicle_status"),
        default=VehicleStatus.available.value, nullable=False, index=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    assigned_instructor: Mapped[Instructor | None] = relationship(
        "Instructor", back_populates="assigned_vehicles")
    bookings: Mapped[list["Booking"]] = relationship("Booking", back_populates="vehicle")

    @property
    def assigned_instructor_name(self) -> str | None:
        """Name of the assigned instructor, if any."""
        return self.assigned_instructor.full_name if self.assigned_instructor else None


class Booking(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """One scheduled lesson. End = start + course lesson duration."""

    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint("end_datetime > start_datetime", name="ck_booking_time_order"),
        Index("ix_bookings_instructor_range", "instructor_id", "start_datetime", "end_datetime"),
        Index("ix_bookings_vehicle_range", "vehicle_id", "start_datetime", "end_datetime"),
        Index("ix_bookings_learner_range", "learner_id", "start_datetime", "end_datetime"),
        Index("ix_bookings_status_start", "status", "start_datetime"),
    )

    booking_code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False, index=True)
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("enrollments.id"), nullable=False, index=True)
    course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("courses.id"), nullable=False, index=True)
    instructor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("instructors.id"), nullable=False, index=True)
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("vehicles.id"), nullable=False, index=True)
    start_datetime: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_datetime: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    lesson_duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    pickup_location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    special_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        _enum(BookingStatus, "booking_status"),
        default=BookingStatus.scheduled.value, nullable=False, index=True)
    lesson_type: Mapped[str] = mapped_column(
        _enum(LessonType, "lesson_type"),
        default=LessonType.included.value, nullable=False, index=True)
    extra_lesson_price_paise: Mapped[int | None] = mapped_column(Integer, nullable=True)
    payment_reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    cancellation_reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    cancellation_counts_as_used: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False)
    # Learner/instructor cancellation *request* (staff perform the cancel).
    cancellation_requested_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True)
    cancellation_request_reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    cancellation_requested_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reschedule_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    learner: Mapped["Learner"] = relationship("Learner")
    enrollment: Mapped["Enrollment"] = relationship("Enrollment")
    course: Mapped["Course"] = relationship("Course")
    instructor: Mapped[Instructor] = relationship("Instructor", back_populates="bookings")
    vehicle: Mapped[Vehicle] = relationship("Vehicle", back_populates="bookings")
    creator: Mapped["User | None"] = relationship("User", foreign_keys=[created_by])
    history: Mapped[list["BookingHistory"]] = relationship(
        "BookingHistory", back_populates="booking", cascade="all, delete-orphan",
        order_by="BookingHistory.created_at")
    extra_lesson: Mapped["ExtraLesson | None"] = relationship(
        "ExtraLesson", back_populates="booking", uselist=False)
    lesson_usage: Mapped["LessonUsage | None"] = relationship(
        "LessonUsage", back_populates="booking", uselist=False)


class BookingHistory(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Append-only history of every booking change (preserved forever)."""

    __tablename__ = "booking_history"

    booking_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("bookings.id", ondelete="CASCADE"), nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[dict] = mapped_column("metadata", JSON, default=dict, nullable=False)

    booking: Mapped[Booking] = relationship("Booking", back_populates="history")
    actor: Mapped["User | None"] = relationship("User", foreign_keys=[actor_user_id])

    @property
    def actor_name(self) -> str | None:
        """Name of the acting user, if known."""
        return self.actor.full_name if self.actor else None


class LearnerSchedulingPreference(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Learner scheduling preferences. Preferred gender + special notes are
    staff-only in API responses to learner/instructor roles."""

    __tablename__ = "learner_scheduling_preferences"

    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id", ondelete="CASCADE"),
        unique=True, nullable=False, index=True)
    preferred_days: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    preferred_time_ranges: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    pickup_location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    preferred_instructor_gender: Mapped[str | None] = mapped_column(
        _enum(Gender, "gender"), nullable=True)
    special_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    learner: Mapped["Learner"] = relationship("Learner")


class LessonUsage(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """One row per booking that consumed (or recorded) a lesson.

    Unique per booking, so reschedules/retries can never double-count.
    ``counts_as_used`` is True for completed included lessons and for
    late-cancellation / no-show when policy says they consume allowance.
    """

    __tablename__ = "lesson_usage"

    booking_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("bookings.id", ondelete="CASCADE"),
        unique=True, nullable=False, index=True)
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("enrollments.id"), nullable=False, index=True)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False, index=True)
    lesson_type: Mapped[str] = mapped_column(_enum(LessonType, "lesson_type"), nullable=False)
    usage_kind: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    counts_as_used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    booking: Mapped[Booking] = relationship("Booking", back_populates="lesson_usage")


class ExtraLesson(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Billing record for a pay-per-lesson / beyond-allowance lesson."""

    __tablename__ = "extra_lessons"

    booking_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("bookings.id", ondelete="CASCADE"),
        unique=True, nullable=False, index=True)
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("enrollments.id"), nullable=False, index=True)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False, index=True)
    price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    billing_reference: Mapped[str] = mapped_column(
        String(20), unique=True, index=True, nullable=False)
    payment_reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="scheduled", nullable=False, index=True)

    booking: Mapped[Booking] = relationship("Booking", back_populates="extra_lesson")


class Notification(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """In-app notification, or external-channel record via a provider.

    External channels use a mock provider unless a real one is configured;
    mock deliveries end as ``mock_not_sent`` — never claimed as sent.
    ``dedupe_key`` is unique so re-running scheduling never duplicates.
    """

    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_due", "status", "scheduled_for"),
    )

    recipient_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    recipient_learner_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("learners.id", ondelete="SET NULL"), nullable=True, index=True)
    recipient_instructor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("instructors.id", ondelete="SET NULL"), nullable=True, index=True)
    recipient_address: Mapped[str | None] = mapped_column(String(255), nullable=True)
    channel: Mapped[str] = mapped_column(
        _enum(NotificationChannel, "notification_channel"), nullable=False, index=True)
    template_key: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        _enum(NotificationStatus, "notification_status"),
        default=NotificationStatus.pending.value, nullable=False, index=True)
    scheduled_for: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    retry_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    dedupe_key: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    booking_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("bookings.id", ondelete="SET NULL"), nullable=True, index=True)
    metadata_json: Mapped[dict] = mapped_column("metadata", JSON, default=dict, nullable=False)


class NotificationTemplate(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Editable message template keyed by (template_key, channel)."""

    __tablename__ = "notification_templates"
    __table_args__ = (
        UniqueConstraint("template_key", "channel", name="uq_template_key_channel"),
    )

    template_key: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    channel: Mapped[str] = mapped_column(
        _enum(NotificationChannel, "notification_channel"), nullable=False)
    subject_template: Mapped[str] = mapped_column(String(255), nullable=False)
    body_template: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class SchedulingSettings(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Singleton scheduling policy row (owner-editable)."""

    __tablename__ = "scheduling_settings"

    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Kolkata", nullable=False)
    cancellation_threshold_hours: Mapped[float] = mapped_column(
        Float, default=3.0, nullable=False)
    late_cancellation_counts_as_used: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False)
    no_show_counts_as_used: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False)
    reminder_hours: Mapped[list] = mapped_column(JSON, default=lambda: [24, 2], nullable=False)
