"""Course catalogue row (prices in integer paise, owner-editable)."""
from sqlalchemy import JSON, Boolean, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import VehicleType
from app.models.enquiry import _enum


def format_rupees(paise: int) -> str:
    """Format paise as a rupee string, e.g. 750000 -> '₹7,500'."""
    rupees, remainder = divmod(paise, 100)
    text = f"₹{rupees:,}"
    if remainder:
        text += f".{remainder:02d}"
    return text


class Course(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "courses"

    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    billing_note: Mapped[str | None] = mapped_column(String(100), nullable=True)
    lessons_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    lesson_duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    features: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    # Configurable eligibility rule (school policy default, owner-editable).
    min_age_years: Mapped[int] = mapped_column(Integer, default=18, nullable=False)
    # V2 scheduling: which fleet type this course uses, and the price of one
    # extra lesson beyond the included allowance (paise, owner-editable).
    vehicle_type: Mapped[str] = mapped_column(
        _enum(VehicleType, "vehicle_type"), default=VehicleType.car.value, nullable=False
    )
    extra_lesson_price_paise: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    enrollments = relationship("Enrollment", back_populates="course")
    interested_enquiries = relationship("Enquiry", back_populates="interested_course")

    @property
    def price_display(self) -> str:
        """Human price, e.g. '₹7,500' or '₹700 per lesson'."""
        text = format_rupees(self.price_paise)
        return f"{text} {self.billing_note}" if self.billing_note else text
