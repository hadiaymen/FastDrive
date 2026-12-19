"""Enquiry schemas."""
import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator

from app.models.enums import EnquirySource, EnquiryStatus, Gender, VehicleType
from app.schemas.common import (
    AuditLogOut, CourseSummary, EmailAddress, LearnerSummary, ORMModel,
    validate_dob, validate_phone,
)
from app.schemas.trial import TrialOut


class EnquiryCreate(BaseModel):
    full_name: str = Field(min_length=1, max_length=255)
    phone_number: str
    source: EnquirySource
    interested_course_id: uuid.UUID
    preferred_vehicle_type: VehicleType
    email: EmailAddress | None = None
    date_of_birth: date | None = None
    address: str | None = None
    pickup_location: str | None = None
    has_learner_licence: bool = False
    preferred_contact_time: str | None = None
    additional_requirements: str | None = None

    _phone = field_validator("phone_number", mode="after")(classmethod(lambda cls, v: validate_phone(v)))
    _dob = field_validator("date_of_birth", mode="after")(classmethod(lambda cls, v: validate_dob(v)))

    @field_validator("full_name", mode="after")
    @classmethod
    def strip_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Full name cannot be empty")
        return value.strip()


class EnquiryUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    phone_number: str | None = None
    source: EnquirySource | None = None
    interested_course_id: uuid.UUID | None = None
    preferred_vehicle_type: VehicleType | None = None
    email: EmailAddress | None = None
    date_of_birth: date | None = None
    address: str | None = None
    pickup_location: str | None = None
    has_learner_licence: bool | None = None
    preferred_contact_time: str | None = None
    additional_requirements: str | None = None
    status: EnquiryStatus | None = None

    _phone = field_validator("phone_number", mode="after")(classmethod(lambda cls, v: validate_phone(v)))
    _dob = field_validator("date_of_birth", mode="after")(classmethod(lambda cls, v: validate_dob(v)))


class ConvertEnquiryRequest(BaseModel):
    """Optional learner-only overrides supplied at conversion time."""

    gender: Gender | None = None
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None
    learner_licence_number: str | None = None
    previous_experience: str | None = None
    special_requirements: str | None = None
    assigned_staff_id: uuid.UUID | None = None

    _phone = field_validator("emergency_contact_phone", mode="after")(
        classmethod(lambda cls, v: validate_phone(v))
    )


class EnquiryOut(ORMModel):
    id: uuid.UUID
    enquiry_code: str
    full_name: str
    phone_number: str
    email: str | None
    date_of_birth: date | None
    address: str | None
    source: EnquirySource
    interested_course_id: uuid.UUID
    interested_course: CourseSummary | None
    preferred_vehicle_type: VehicleType
    pickup_location: str | None
    has_learner_licence: bool
    preferred_contact_time: str | None
    additional_requirements: str | None
    status: EnquiryStatus
    registered_by_id: uuid.UUID | None
    registered_by_name: str | None
    converted_learner_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class EnquiryDetail(EnquiryOut):
    history: list[AuditLogOut] = []
    converted_learner: LearnerSummary | None = None
    trials: list[TrialOut] = []
