"""Document schemas (storage_key is never exposed)."""
import uuid
from datetime import datetime

from pydantic import BaseModel

from app.models.enums import DocumentType, VerificationStatus
from app.schemas.common import LearnerSummary, ORMModel


class DocumentOut(ORMModel):
    id: uuid.UUID
    learner_id: uuid.UUID
    learner: LearnerSummary | None
    document_type: DocumentType
    original_filename: str
    content_type: str
    size_bytes: int
    verification_status: VerificationStatus
    review_notes: str | None
    uploaded_by_id: uuid.UUID | None
    uploaded_by_name: str | None
    created_at: datetime
    updated_at: datetime


class DocumentUpdate(BaseModel):
    verification_status: VerificationStatus | None = None
    review_notes: str | None = None
