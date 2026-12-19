"""Learner: the central profile every other module links to."""
import uuid
from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Date, Enum, ForeignKey, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import Gender, LearnerStatus, VehicleType
from app.models.enquiry import _enum

if TYPE_CHECKING:
    from app.models.document import LearnerDocument
    from app.models.enquiry import Enquiry
    from app.models.enrollment import Enrollment
    from app.models.trial_lesson import TrialLesson
    from app.models.user import User


class Learner(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "learners"

    learner_code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    gender: Mapped[str | None] = mapped_column(_enum(Gender, "gender"), nullable=True)
    phone_number: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    emergency_contact_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    emergency_contact_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    preferred_vehicle_type: Mapped[str] = mapped_column(
        _enum(VehicleType, "vehicle_type"), nullable=False
    )
    has_learner_licence: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    learner_licence_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    previous_experience: Mapped[str | None] = mapped_column(Text, nullable=True)
    pickup_location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    special_requirements: Mapped[str | None] = mapped_column(Text, nullable=True)
    registration_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
    registration_source: Mapped[str | None] = mapped_column(String(50), nullable=True)
    status: Mapped[str] = mapped_column(
        _enum(LearnerStatus, "learner_status"), default=LearnerStatus.registered.value,
        nullable=False, index=True,
    )
    assigned_staff_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    enquiry_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("enquiries.id", ondelete="SET NULL"), unique=True, nullable=True
    )

    assigned_staff: Mapped["User | None"] = relationship("User", foreign_keys=[assigned_staff_id])
    source_enquiry: Mapped["Enquiry | None"] = relationship(
        "Enquiry", foreign_keys=[enquiry_id]
    )
    user_account: Mapped["User | None"] = relationship(
        "User", back_populates="learner_profile", foreign_keys="User.learner_id"
    )
    enrollments: Mapped[list["Enrollment"]] = relationship(
        "Enrollment", back_populates="learner", order_by="Enrollment.created_at"
    )
    documents: Mapped[list["LearnerDocument"]] = relationship(
        "LearnerDocument", back_populates="learner", order_by="LearnerDocument.created_at"
    )
    trial_lessons: Mapped[list["TrialLesson"]] = relationship(
        "TrialLesson", back_populates="learner", order_by="TrialLesson.created_at"
    )

    @property
    def age(self) -> int | None:
        """Age in whole years from date of birth, or None if unknown."""
        if self.date_of_birth is None:
            return None
        today = date.today()
        years = today.year - self.date_of_birth.year
        if (today.month, today.day) < (self.date_of_birth.month, self.date_of_birth.day):
            years -= 1
        return years

    @property
    def assigned_staff_name(self) -> str | None:
        """Name of the assigned office-staff member."""
        return self.assigned_staff.full_name if self.assigned_staff else None
