"""TrialLesson: basic V1 trial scheduling/tracking (no timetable engine)."""
import uuid
from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Date, ForeignKey, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import TrialStatus, VehicleType
from app.models.enquiry import _enum

if TYPE_CHECKING:
    from app.models.enquiry import Enquiry
    from app.models.learner import Learner


class TrialLesson(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "trial_lessons"

    trial_code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    enquiry_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("enquiries.id", ondelete="SET NULL"), nullable=True, index=True
    )
    learner_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("learners.id", ondelete="SET NULL"), nullable=True, index=True
    )
    prospect_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    phone_number: Mapped[str | None] = mapped_column(String(20), nullable=True)
    vehicle_type: Mapped[str] = mapped_column(_enum(VehicleType, "vehicle_type"), nullable=False)
    preferred_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    preferred_time: Mapped[str | None] = mapped_column(String(5), nullable=True)  # "HH:MM"
    pickup_location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(
        _enum(TrialStatus, "trial_status"), default=TrialStatus.requested.value,
        nullable=False, index=True,
    )
    staff_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    learner_interest: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    enquiry: Mapped["Enquiry | None"] = relationship("Enquiry", back_populates="trial_lessons")
    learner: Mapped["Learner | None"] = relationship("Learner", back_populates="trial_lessons")
