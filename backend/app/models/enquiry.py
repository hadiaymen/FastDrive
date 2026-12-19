"""Enquiry: a potential learner who contacted the school."""
import uuid
from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Date, Enum, ForeignKey, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import EnquirySource, EnquiryStatus, VehicleType

if TYPE_CHECKING:
    from app.models.course import Course
    from app.models.learner import Learner
    from app.models.trial_lesson import TrialLesson
    from app.models.user import User


def _enum(enum_cls, name):
    return Enum(enum_cls, native_enum=False, values_callable=lambda e: [m.value for m in e], name=name)


class Enquiry(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "enquiries"

    enquiry_code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    phone_number: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(_enum(EnquirySource, "enquiry_source"), nullable=False, index=True)
    interested_course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("courses.id"), nullable=False, index=True
    )
    preferred_vehicle_type: Mapped[str] = mapped_column(
        _enum(VehicleType, "vehicle_type"), nullable=False
    )
    pickup_location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    has_learner_licence: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    preferred_contact_time: Mapped[str | None] = mapped_column(String(100), nullable=True)
    additional_requirements: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        _enum(EnquiryStatus, "enquiry_status"), default=EnquiryStatus.new.value,
        nullable=False, index=True,
    )
    registered_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    converted_learner_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid,
        ForeignKey("learners.id", ondelete="SET NULL", use_alter=True,
                   name="fk_enquiries_converted_learner_id"),
        unique=True, nullable=True,
    )

    interested_course: Mapped["Course"] = relationship("Course", back_populates="interested_enquiries")
    registered_by: Mapped["User | None"] = relationship("User", foreign_keys=[registered_by_id])
    # Note: Learner.source_enquiry uses the separate learners.enquiry_id FK;
    # both columns are kept in sync by the conversion service.
    converted_learner: Mapped["Learner | None"] = relationship(
        "Learner", foreign_keys=[converted_learner_id]
    )
    trial_lessons: Mapped[list["TrialLesson"]] = relationship(
        "TrialLesson", back_populates="enquiry", order_by="TrialLesson.created_at"
    )

    @property
    def registered_by_name(self) -> str | None:
        """Name of the staff member who registered the enquiry."""
        return self.registered_by.full_name if self.registered_by else None
