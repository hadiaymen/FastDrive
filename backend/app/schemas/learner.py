"""Learner schemas."""
import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator

from app.models.enums import Gender, LearnerStatus, VehicleType
from app.schemas.common import (
    AuditLogOut, EmailAddress, EnquirySummary, ORMModel, validate_dob,
    validate_phone,
)
from app.schemas.document import DocumentOut
from app.schemas.enrollment import EnrollmentOut
from app.schemas.trial import TrialOut


class LearnerCreate(BaseModel):
    full_name: str = Field(min_length=1, max_length=255)
    phone_number: str
    date_of_birth: date | None = None
    gender: Gender | None = None
    email: EmailAddress | None = None
    address: str | None = None
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None
    preferred_vehicle_type: VehicleType
    has_learner_licence: bool = False
    learner_licence_number: str | None = None
    previous_experience: str | None = None
    pickup_location: str | None = None
    special_requirements: str | None = None
    registration_source: str | None = None
    status: LearnerStatus = LearnerStatus.registered
    assigned_staff_id: uuid.UUID | None = None

    _phone = field_validator("phone_number", "emergency_contact_phone", mode="after")(
        classmethod(lambda cls, v: validate_phone(v))
    )
    _dob = field_validator("date_of_birth", mode="after")(classmethod(lambda cls, v: validate_dob(v)))

    @field_validator("full_name", mode="after")
    @classmethod
    def strip_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Full name cannot be empty")
        return value.strip()


class LearnerUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    phone_number: str | None = None
    date_of_birth: date | None = None
    gender: Gender | None = None
    email: EmailAddress | None = None
    address: str | None = None
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None
    preferred_vehicle_type: VehicleType | None = None
    has_learner_licence: bool | None = None
    learner_licence_number: str | None = None
    previous_experience: str | None = None
    pickup_location: str | None = None
    special_requirements: str | None = None
    registration_source: str | None = None
    status: LearnerStatus | None = None
    assigned_staff_id: uuid.UUID | None = None

    _phone = field_validator("phone_number", "emergency_contact_phone", mode="after")(
        classmethod(lambda cls, v: validate_phone(v))
    )
    _dob = field_validator("date_of_birth", mode="after")(classmethod(lambda cls, v: validate_dob(v)))


class LearnerOut(ORMModel):
    id: uuid.UUID
    learner_code: str
    full_name: str
    date_of_birth: date | None
    age: int | None
    gender: Gender | None
    phone_number: str
    email: str | None
    address: str | None
    emergency_contact_name: str | None
    emergency_contact_phone: str | None
    preferred_vehicle_type: VehicleType
    has_learner_licence: bool
    learner_licence_number: str | None
    previous_experience: str | None
    pickup_location: str | None
    special_requirements: str | None
    registration_date: date
    registration_source: str | None
    status: LearnerStatus
    assigned_staff_id: uuid.UUID | None
    assigned_staff_name: str | None
    enquiry_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class LearnerDetail(LearnerOut):
    enquiry: EnquirySummary | None = None
    enrollments: list[EnrollmentOut] = []
    documents: list[DocumentOut] = []
    trials: list[TrialOut] = []
    history: list[AuditLogOut] = []
