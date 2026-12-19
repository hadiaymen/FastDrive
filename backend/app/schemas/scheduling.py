"""V2 scheduling schemas (BUILD-CONTRACT-V2 payload shapes)."""
import uuid
from datetime import date, datetime, time

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models.enums import (
    BookingStatus, Gender, LeaveApprovalStatus, LessonType,
    NotificationChannel, VehicleStatus, VehicleType,
)
from app.schemas.common import EmailAddress, ORMModel
from app.utils.phone import normalize_phone


def _phone(value: str | None) -> str | None:
    return normalize_phone(value) if value else None


# --- instructors -----------------------------------------------------------
class AvailabilityIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_time: time
    end_time: time
    is_available: bool = True

    @model_validator(mode="after")
    def _order(self) -> "AvailabilityIn":
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class AvailabilityOut(ORMModel):
    id: uuid.UUID
    weekday: int
    start_time: time
    end_time: time
    is_available: bool


class BreakIn(BaseModel):
    weekday: int | None = Field(default=None, ge=0, le=6)
    break_date: date | None = None
    start_time: time
    end_time: time
    reason: str | None = Field(default=None, max_length=255)

    @model_validator(mode="after")
    def _check(self) -> "BreakIn":
        if (self.weekday is None) == (self.break_date is None):
            raise ValueError("Provide exactly one of weekday or break_date")
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class BreakOut(ORMModel):
    id: uuid.UUID
    weekday: int | None
    break_date: date | None
    start_time: time
    end_time: time
    reason: str | None


class LeaveIn(BaseModel):
    start_datetime: datetime
    end_datetime: datetime
    reason: str | None = Field(default=None, max_length=500)
    approval_status: LeaveApprovalStatus | None = None

    @model_validator(mode="after")
    def _order(self) -> "LeaveIn":
        if self.end_datetime <= self.start_datetime:
            raise ValueError("end_datetime must be after start_datetime")
        return self


class LeaveUpdate(BaseModel):
    start_datetime: datetime | None = None
    end_datetime: datetime | None = None
    reason: str | None = Field(default=None, max_length=500)
    approval_status: LeaveApprovalStatus | None = None


class LeaveOut(ORMModel):
    id: uuid.UUID
    start_datetime: datetime
    end_datetime: datetime
    reason: str | None
    approval_status: str


class InstructorCreate(BaseModel):
    full_name: str = Field(min_length=1, max_length=255)
    user_id: uuid.UUID | None = None
    contact_number: str | None = None
    email: EmailAddress | None = None
    gender: Gender | None = None
    qualification: str | None = Field(default=None, max_length=255)
    vehicle_types: list[VehicleType] = Field(default_factory=list)
    is_active: bool = True
    availability: list[AvailabilityIn] | None = None
    breaks: list[BreakIn] | None = None
    leave: list[LeaveIn] | None = None

    _phone_validator = field_validator("contact_number", mode="after")(_phone)


class InstructorUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    user_id: uuid.UUID | None = None
    contact_number: str | None = None
    email: EmailAddress | None = None
    gender: Gender | None = None
    qualification: str | None = Field(default=None, max_length=255)
    vehicle_types: list[VehicleType] | None = None
    is_active: bool | None = None
    availability: list[AvailabilityIn] | None = None
    breaks: list[BreakIn] | None = None
    leave: list[LeaveIn] | None = None

    _phone_validator = field_validator("contact_number", mode="after")(_phone)


class InstructorOut(BaseModel):
    id: uuid.UUID
    instructor_code: str
    user_id: uuid.UUID | None
    full_name: str
    contact_number: str | None
    email: str | None
    gender: str | None  # staff/owner only; null for learner/instructor
    qualification: str | None
    vehicle_types: list[str]
    is_active: bool
    availability: list[AvailabilityOut]
    breaks: list[BreakOut]
    leave: list[LeaveOut]
    upcoming_lessons_count: int
    created_at: datetime
    updated_at: datetime


class AvailabilityReplace(BaseModel):
    availability: list[AvailabilityIn]


# --- vehicles --------------------------------------------------------------
class VehicleCreate(BaseModel):
    registration_number: str = Field(min_length=1, max_length=50)
    vehicle_type: VehicleType
    model: str | None = Field(default=None, max_length=255)
    transmission_type: str | None = Field(default=None, max_length=50)
    assigned_instructor_id: uuid.UUID | None = None
    availability_status: VehicleStatus | None = None
    operational_status: VehicleStatus | None = None
    notes: str | None = None


class VehicleUpdate(BaseModel):
    registration_number: str | None = Field(default=None, min_length=1, max_length=50)
    vehicle_type: VehicleType | None = None
    model: str | None = Field(default=None, max_length=255)
    transmission_type: str | None = Field(default=None, max_length=50)
    assigned_instructor_id: uuid.UUID | None = None
    availability_status: VehicleStatus | None = None
    operational_status: VehicleStatus | None = None
    notes: str | None = None


class VehicleStatusUpdate(BaseModel):
    status: VehicleStatus | None = None
    availability_status: VehicleStatus | None = None
    operational_status: VehicleStatus | None = None
    notes: str | None = None


class VehicleOut(BaseModel):
    id: uuid.UUID
    vehicle_code: str
    registration_number: str
    vehicle_type: str
    model: str | None
    transmission_type: str | None
    assigned_instructor_id: uuid.UUID | None
    assigned_instructor_name: str | None
    availability_status: str
    operational_status: str
    status: str  # display status; may be "booked" (derived)
    notes: str | None
    upcoming_bookings_count: int
    created_at: datetime
    updated_at: datetime


# --- bookings --------------------------------------------------------------
class BookingCreate(BaseModel):
    learner_id: uuid.UUID
    enrollment_id: uuid.UUID | None = None
    instructor_id: uuid.UUID
    vehicle_id: uuid.UUID
    start_datetime: datetime
    pickup_location: str | None = Field(default=None, max_length=255)
    special_instructions: str | None = None
    lesson_type: LessonType | None = None
    allow_extra: bool = False
    extra_lesson_price_paise: int | None = Field(default=None, ge=0)
    payment_reference: str | None = Field(default=None, max_length=100)
    status: BookingStatus | None = None  # scheduled|confirmed only
    # Gender-preference override: staff must opt in explicitly, with reason.
    override_preference: bool = False
    override_reason: str | None = Field(default=None, max_length=500)


class BookingUpdate(BaseModel):
    instructor_id: uuid.UUID | None = None
    vehicle_id: uuid.UUID | None = None
    pickup_location: str | None = Field(default=None, max_length=255)
    special_instructions: str | None = None
    status: BookingStatus | None = None  # scheduled|confirmed only
    payment_reference: str | None = Field(default=None, max_length=100)
    override_preference: bool = False
    override_reason: str | None = Field(default=None, max_length=500)


class BookingCancel(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class BookingReschedule(BaseModel):
    new_start_datetime: datetime
    instructor_id: uuid.UUID | None = None
    vehicle_id: uuid.UUID | None = None
    reason: str | None = Field(default=None, max_length=500)
    override_preference: bool = False
    override_reason: str | None = Field(default=None, max_length=500)


class BookingAction(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class BookingOut(BaseModel):
    id: uuid.UUID
    booking_code: str
    learner_id: uuid.UUID
    learner_name: str
    learner_code: str
    enrollment_id: uuid.UUID
    enrollment_code: str
    course_id: uuid.UUID
    course_name: str
    instructor_id: uuid.UUID
    instructor_name: str
    vehicle_id: uuid.UUID
    vehicle_registration_number: str
    vehicle_type: str
    start_datetime: datetime
    end_datetime: datetime
    lesson_duration_minutes: int
    pickup_location: str | None
    special_instructions: str | None
    status: str
    lesson_type: str
    extra_lesson_price_paise: int | None
    billing_reference: str | None = None
    payment_reference: str | None
    created_by: uuid.UUID | None
    created_by_name: str | None
    cancellation_reason: str | None
    cancelled_at: datetime | None
    cancelled_by: uuid.UUID | None
    cancellation_counts_as_used: bool
    cancellation_requested_at: datetime | None
    cancellation_request_reason: str | None
    reschedule_count: int
    created_at: datetime
    updated_at: datetime


class BookingHistoryOut(ORMModel):
    id: uuid.UUID
    booking_id: uuid.UUID
    action: str
    actor_user_id: uuid.UUID | None
    actor_name: str | None = None
    summary: str
    created_at: datetime
    updated_at: datetime


# --- learner scheduling ----------------------------------------------------
class LessonBalanceOut(BaseModel):
    learner_id: uuid.UUID
    enrollment_id: uuid.UUID
    course_id: uuid.UUID
    course_name: str
    total_lessons: int | None
    completed_lessons: int
    upcoming_lessons: int
    remaining_lessons: int | None
    cancelled_lessons: int
    late_cancelled_lessons: int
    no_show_lessons: int
    used_lessons: int
    extra_lessons: int
    extra_lessons_completed: int
    extra_lessons_upcoming: int


class TimeRange(BaseModel):
    start_time: time
    end_time: time

    @model_validator(mode="after")
    def _order(self) -> "TimeRange":
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class PreferencesIn(BaseModel):
    preferred_days: list[int] = Field(default_factory=list)
    preferred_time_ranges: list[TimeRange] = Field(default_factory=list)
    pickup_location: str | None = Field(default=None, max_length=255)
    preferred_instructor_gender: Gender | None = None
    special_notes: str | None = None

    @field_validator("preferred_days")
    @classmethod
    def _days(cls, value: list[int]) -> list[int]:
        if any(day < 0 or day > 6 for day in value):
            raise ValueError("preferred_days must be weekday numbers 0-6")
        return sorted(set(value))


class PreferencesOut(BaseModel):
    learner_id: uuid.UUID
    preferred_days: list[int]
    preferred_time_ranges: list[dict]
    pickup_location: str | None
    preferred_instructor_gender: str | None  # staff-only; null otherwise
    special_notes: str | None  # staff-only; null otherwise
    updated_at: datetime | None


# --- notifications / settings ----------------------------------------------
class NotificationOut(ORMModel):
    id: uuid.UUID
    recipient_user_id: uuid.UUID | None
    recipient_learner_id: uuid.UUID | None
    recipient_instructor_id: uuid.UUID | None
    recipient_address: str | None
    channel: str
    template_key: str
    title: str
    body: str
    status: str
    scheduled_for: datetime
    sent_at: datetime | None
    read_at: datetime | None
    failure_reason: str | None
    retry_count: int
    dedupe_key: str
    booking_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class NotificationPatch(BaseModel):
    action: str | None = None  # read | cancel | retry
    status: str | None = None  # alias: read | cancelled


class NotificationTemplateIn(BaseModel):
    template_key: str = Field(min_length=1, max_length=100)
    channel: NotificationChannel
    subject_template: str = Field(min_length=1, max_length=255)
    body_template: str = Field(min_length=1)
    is_active: bool = True


class NotificationTemplateOut(ORMModel):
    id: uuid.UUID
    template_key: str
    channel: str
    subject_template: str
    body_template: str
    is_active: bool
    created_at: datetime
    updated_at: datetime


class SchedulingSettingsOut(BaseModel):
    timezone: str
    cancellation_threshold_hours: float
    late_cancellation_counts_as_used: bool
    no_show_counts_as_used: bool
    reminder_hours: list[float]
    external_notifications_enabled: bool


class SchedulingSettingsUpdate(BaseModel):
    timezone: str | None = Field(default=None, max_length=64)
    cancellation_threshold_hours: float | None = Field(default=None, ge=0, le=720)
    late_cancellation_counts_as_used: bool | None = None
    no_show_counts_as_used: bool | None = None
    reminder_hours: list[float] | None = None

    @field_validator("reminder_hours")
    @classmethod
    def _reminders(cls, value: list[float] | None) -> list[float] | None:
        if value is not None and any(hours < 0 or hours > 24 * 30 for hours in value):
            raise ValueError("reminder_hours must be between 0 and 720")
        return value
