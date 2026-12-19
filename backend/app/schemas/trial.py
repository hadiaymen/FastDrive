"""Trial-lesson schemas."""
import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator

from app.models.enums import TrialStatus, VehicleType
from app.schemas.common import ORMModel, validate_phone

_TIME_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"


class TrialCreate(BaseModel):
    enquiry_id: uuid.UUID | None = None
    learner_id: uuid.UUID | None = None
    prospect_name: str = Field(min_length=1, max_length=255)
    phone_number: str | None = None
    vehicle_type: VehicleType
    preferred_date: date | None = None
    preferred_time: str | None = Field(default=None, pattern=_TIME_PATTERN)
    pickup_location: str | None = None
    status: TrialStatus = TrialStatus.requested
    staff_notes: str | None = None

    _phone = field_validator("phone_number", mode="after")(classmethod(lambda cls, v: validate_phone(v)))


class TrialUpdate(BaseModel):
    enquiry_id: uuid.UUID | None = None
    learner_id: uuid.UUID | None = None
    prospect_name: str | None = Field(default=None, min_length=1, max_length=255)
    phone_number: str | None = None
    vehicle_type: VehicleType | None = None
    preferred_date: date | None = None
    preferred_time: str | None = Field(default=None, pattern=_TIME_PATTERN)
    pickup_location: str | None = None
    status: TrialStatus | None = None
    staff_notes: str | None = None
    feedback: str | None = None
    learner_interest: bool | None = None

    _phone = field_validator("phone_number", mode="after")(classmethod(lambda cls, v: validate_phone(v)))


class TrialOut(ORMModel):
    id: uuid.UUID
    trial_code: str
    enquiry_id: uuid.UUID | None
    learner_id: uuid.UUID | None
    prospect_name: str
    phone_number: str | None
    vehicle_type: VehicleType
    preferred_date: date | None
    preferred_time: str | None
    pickup_location: str | None
    status: TrialStatus
    staff_notes: str | None
    feedback: str | None
    learner_interest: bool | None
    created_at: datetime
    updated_at: datetime
