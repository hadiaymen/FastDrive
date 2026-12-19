"""Enrollment schemas (money in integer paise)."""
import uuid
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, Field

from app.models.enums import EnrollmentStatus, PaymentStatus
from app.schemas.common import CourseSummary, LearnerSummary, ORMModel


class EnrollmentCreate(BaseModel):
    learner_id: uuid.UUID
    course_id: uuid.UUID
    discount_paise: int = Field(default=0, ge=0)
    payment_status: PaymentStatus = PaymentStatus.unpaid
    status: EnrollmentStatus = EnrollmentStatus.draft


class EnrollmentUpdate(BaseModel):
    status: EnrollmentStatus | None = None
    payment_status: PaymentStatus | None = None
    discount_paise: int | None = Field(default=None, ge=0)


class SignatureSummary(ORMModel):
    id: uuid.UUID
    signer_name: str
    consent: bool
    signed_at: datetime
    document_version: str
    signing_user_id: uuid.UUID | None
    has_signature_image: bool


class FormSummary(ORMModel):
    id: uuid.UUID
    enrollment_id: uuid.UUID
    version: int
    terms_version: str
    generated_by_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class EnrollmentOut(ORMModel):
    id: uuid.UUID
    enrollment_code: str
    learner_id: uuid.UUID
    learner: LearnerSummary | None
    course_id: uuid.UUID
    course: CourseSummary | None
    enrollment_date: date
    course_price_paise: int
    discount_paise: int
    final_fee_paise: int
    payment_status: PaymentStatus
    status: EnrollmentStatus
    terms_accepted: bool
    created_at: datetime
    updated_at: datetime


class EnrollmentDetail(EnrollmentOut):
    form: FormSummary | None = None
    signature: SignatureSummary | None = None


class EnrollmentFormOut(FormSummary):
    snapshot: dict[str, Any]
    signature: SignatureSummary | None = None


class SignRequest(BaseModel):
    signature_data_url: str | None = None
    consent: bool = False
    signer_name: str = Field(min_length=1, max_length=255)
