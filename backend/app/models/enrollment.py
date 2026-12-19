"""Enrollment: a learner enrolled in a course at a snapshot price."""
import uuid
from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Date, ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import EnrollmentStatus, PaymentStatus
from app.models.enquiry import _enum

if TYPE_CHECKING:
    from app.models.course import Course
    from app.models.learner import Learner
    from app.models.signature import EnrollmentForm, SignatureRecord


class Enrollment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "enrollments"

    enrollment_code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("learners.id"), nullable=False, index=True
    )
    course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("courses.id"), nullable=False, index=True
    )
    enrollment_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
    # Snapshot of the course price at enrollment time (paise); historical
    # records keep this even if the course price later changes.
    course_price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    discount_paise: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    final_fee_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    payment_status: Mapped[str] = mapped_column(
        _enum(PaymentStatus, "payment_status"), default=PaymentStatus.unpaid.value,
        nullable=False, index=True,
    )
    status: Mapped[str] = mapped_column(
        _enum(EnrollmentStatus, "enrollment_status"), default=EnrollmentStatus.draft.value,
        nullable=False, index=True,
    )
    terms_accepted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    learner: Mapped["Learner"] = relationship("Learner", back_populates="enrollments")
    course: Mapped["Course"] = relationship("Course", back_populates="enrollments")
    enrollment_form: Mapped["EnrollmentForm | None"] = relationship(
        "EnrollmentForm", back_populates="enrollment", uselist=False
    )
    signature_record: Mapped["SignatureRecord | None"] = relationship(
        "SignatureRecord", back_populates="enrollment", uselist=False
    )
