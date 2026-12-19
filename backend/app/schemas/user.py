"""Auth and user-management schemas."""
import uuid
from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.models.enums import Role
from app.schemas.common import EmailAddress, ORMModel


class LoginRequest(BaseModel):
    email: EmailAddress
    password: str = Field(min_length=1)

    @field_validator("email", mode="after")
    @classmethod
    def lower_email(cls, value: str) -> str:
        return value.lower()


class UserOut(ORMModel):
    id: uuid.UUID
    email: str
    full_name: str
    role: Role
    is_active: bool
    learner_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserCreate(BaseModel):
    email: EmailAddress
    password: str = Field(min_length=8)
    full_name: str = Field(min_length=1, max_length=255)
    role: Role
    learner_id: uuid.UUID | None = None
    is_active: bool = True

    @field_validator("email", mode="after")
    @classmethod
    def lower_email(cls, value: str) -> str:
        return value.lower()


class UserUpdate(BaseModel):
    email: EmailAddress | None = None
    password: str | None = Field(default=None, min_length=8)
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    role: Role | None = None
    learner_id: uuid.UUID | None = None
    is_active: bool | None = None

    @field_validator("email", mode="after")
    @classmethod
    def lower_email(cls, value: str | None) -> str | None:
        return value.lower() if value else value
