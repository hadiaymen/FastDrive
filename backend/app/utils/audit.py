"""Audit-log helper used by every service that mutates important data."""
import uuid
from typing import Any

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog


def record_audit(
    db: Session,
    actor_user_id: uuid.UUID | None,
    action: str,
    entity_type: str,
    entity_id: uuid.UUID | None,
    summary: str,
    metadata: dict[str, Any] | None = None,
) -> AuditLog:
    """Append an audit entry (flushed, committed with the caller's txn)."""
    entry = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        summary=summary,
        metadata_json=metadata or {},
    )
    db.add(entry)
    db.flush()
    return entry


def history_for(db: Session, entity_type: str, entity_id: uuid.UUID, limit: int = 50) -> list[AuditLog]:
    """Recent audit entries for one entity, newest first."""
    from sqlalchemy import select

    return list(
        db.scalars(
            select(AuditLog)
            .where(AuditLog.entity_type == entity_type, AuditLog.entity_id == entity_id)
            .order_by(AuditLog.created_at.desc())
            .limit(limit)
        )
    )
