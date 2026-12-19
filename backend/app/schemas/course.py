"""Course schemas."""
import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.models.enums import VehicleType
from app.schemas.common import ORMModel


class CourseOut(ORMModel):
    id: uuid.UUID
    slug: str
    name: str
    description: str
    price_paise: int
    price_display: str
    billing_note: str | None
    lessons_count: int | None
    lesson_duration_minutes: int
    features: list[str]
    min_age_years: int
    vehicle_type: str = "car"
    extra_lesson_price_paise: int | None = None
    is_active: bool
    sort_order: int
    created_at: datetime
    updated_at: datetime


class CourseUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    price_paise: int | None = Field(default=None, ge=0)
    features: list[str] | None = None
    min_age_years: int | None = Field(default=None, ge=0, le=100)
    is_active: bool | None = None
    vehicle_type: VehicleType | None = None
    extra_lesson_price_paise: int | None = Field(default=None, ge=0)
    lessons_count: int | None = Field(default=None, ge=0)
    lesson_duration_minutes: int | None = Field(default=None, ge=1, le=480)
