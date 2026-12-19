"""AuditLog: traceability for every important action."""
import uuid
from typing import TYPE_CHECKING

from sqlalchemy import JSON, ForeignKey, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.user import User


class AuditLog(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "audit_logs"

    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    action: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    entity_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, nullable=True, index=True)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    # Column named "metadata" in DB; attribute renamed (SQLAlchemy reserves it).
    metadata_json: Mapped[dict] = mapped_column("metadata", JSON, default=dict, nullable=False)

    actor: Mapped["User | None"] = relationship("User", foreign_keys=[actor_user_id])

    @property
    def actor_name(self) -> str | None:
        """Name of the acting user, if known."""
        return self.actor.full_name if self.actor else None
