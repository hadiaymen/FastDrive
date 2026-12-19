"""EnrollmentForm (versioned snapshot) and SignatureRecord (acceptance)."""
import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.enrollment import Enrollment
    from app.models.learner import Learner
    from app.models.user import User


class EnrollmentForm(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Generated enrollment form; snapshot retains the accepted version."""

    __tablename__ = "enrollment_forms"

    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("enrollments.id"), unique=True, nullable=False, index=True
    )
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    terms_version: Mapped[str] = mapped_column(String(20), nullable=False)
    snapshot: Mapped[dict] = mapped_column(JSON, nullable=False)
    generated_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    enrollment: Mapped["Enrollment"] = relationship("Enrollment", back_populates="enrollment_form")
    signature: Mapped["SignatureRecord | None"] = relationship(
        "SignatureRecord", back_populates="enrollment_form", uselist=False
    )


class SignatureRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Electronic signature / explicit consent record for an enrollment.

    A drawn signature is stored as a PNG object via the storage layer.
    This is a consent record, not a claim of compliance with every legal
    e-signature requirement; a compliant provider can be integrated later.
    """

    __tablename__ = "signature_records"

    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("enrollments.id"), unique=True, nullable=False, index=True
    )
    form_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("enrollment_forms.id"), unique=True, nullable=False
    )
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False, index=True
    )
    signer_name: Mapped[str] = mapped_column(String(255), nullable=False)
    consent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    signed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    document_version: Mapped[str] = mapped_column(String(20), nullable=False)
    signing_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    storage_key: Mapped[str | None] = mapped_column(String(500), nullable=True)

    enrollment: Mapped["Enrollment"] = relationship("Enrollment", back_populates="signature_record")
    enrollment_form: Mapped["EnrollmentForm"] = relationship(
        "EnrollmentForm", back_populates="signature"
    )
    learner: Mapped["Learner"] = relationship("Learner")
    signing_user: Mapped["User | None"] = relationship("User", foreign_keys=[signing_user_id])

    @property
    def has_signature_image(self) -> bool:
        """True when a drawn signature image was captured."""
        return self.storage_key is not None
