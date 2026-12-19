"""User account (owner / office staff / instructor / learner login)."""
import uuid
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Enum, ForeignKey, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import Role

if TYPE_CHECKING:
    from app.models.learner import Learner


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(
        Enum(Role, native_enum=False, values_callable=lambda e: [m.value for m in e], name="role"),
        nullable=False, index=True,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # Set only for role=learner: the profile this login may access.
    learner_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid,
        ForeignKey("learners.id", ondelete="SET NULL", use_alter=True, name="fk_users_learner_id"),
        unique=True, nullable=True,
    )

    learner_profile: Mapped["Learner | None"] = relationship(
        "Learner", back_populates="user_account", foreign_keys=[learner_id]
    )
