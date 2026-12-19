"""LearnerDocument: metadata only — binaries live in object storage."""
import uuid
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import DocumentType, VerificationStatus
from app.models.enquiry import _enum

if TYPE_CHECKING:
    from app.models.learner import Learner
    from app.models.user import User


class LearnerDocument(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "learner_documents"

    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False, index=True
    )
    document_type: Mapped[str] = mapped_column(
        _enum(DocumentType, "document_type"), nullable=False, index=True
    )
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(100), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_key: Mapped[str] = mapped_column(String(500), unique=True, nullable=False)
    verification_status: Mapped[str] = mapped_column(
        _enum(VerificationStatus, "verification_status"),
        default=VerificationStatus.uploaded.value, nullable=False, index=True,
    )
    review_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    uploaded_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    learner: Mapped["Learner"] = relationship("Learner", back_populates="documents")
    uploaded_by: Mapped["User | None"] = relationship("User", foreign_keys=[uploaded_by_id])

    @property
    def uploaded_by_name(self) -> str | None:
        """Name of the staff member who uploaded the document."""
        return self.uploaded_by.full_name if self.uploaded_by else None
