"""Shared schema helpers: base config, phone/DOB validators, summaries."""
import uuid
from datetime import date, datetime
from typing import Any, Generic, TypeVar

from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator

from app.utils.phone import normalize_phone

T = TypeVar("T")


class ORMModel(BaseModel):
    """Base for response schemas built from ORM objects."""

    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    """Contract list envelope."""

    items: list[T]
    total: int
    page: int
    page_size: int


def validate_phone(value: str | None) -> str | None:
    """Normalize a phone field, raising a validation error when invalid."""
    if value is None:
        return None
    return normalize_phone(value)


def validate_dob(value: date | None) -> date | None:
    """Date of birth must be in the past (and plausible)."""
    if value is None:
        return None
    if value >= date.today():
        raise ValueError("Date of birth must be in the past")
    if value.year < 1900:
        raise ValueError("Date of birth is not plausible")
    return value


class CourseSummary(ORMModel):
    id: uuid.UUID
    name: str
    slug: str | None = None


class LearnerSummary(ORMModel):
    id: uuid.UUID
    learner_code: str
    full_name: str
    phone_number: str | None = None


class EnquirySummary(ORMModel):
    id: uuid.UUID
    enquiry_code: str
    full_name: str
    phone_number: str
    status: str


class AuditLogOut(ORMModel):
    id: uuid.UUID
    actor_user_id: uuid.UUID | None
    actor_name: str | None = None
    action: str
    entity_type: str
    entity_id: uuid.UUID | None
    summary: str
    metadata: dict[str, Any] = Field(default_factory=dict, validation_alias="metadata_json")
    created_at: datetime
    updated_at: datetime


def _validate_email(value: str) -> str:
    """Lightweight email check (allows local-dev domains like .local)."""
    value = value.strip().lower()
    local, sep, domain = value.partition("@")
    if not sep or not local or "." not in domain or " " in value:
        raise ValueError("Enter a valid email address")
    return value


# EmailStr rejects special-use domains (owner@firstgear.local is the
# documented dev seed), so the API uses this permissive validator.
EmailAddress = Annotated[str, AfterValidator(_validate_email)]
