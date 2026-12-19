"""Audit-log route (owner only)."""
import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import require_owner
from app.models.audit_log import AuditLog
from app.models.user import User
from app.schemas.common import AuditLogOut, Page
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["audit"])


@router.get("/audit-logs", response_model=Page[AuditLogOut])
def list_audit_logs(
    entity_type: str | None = None,
    entity_id: uuid.UUID | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_owner),
) -> dict:
    """Audit entries, newest first, optionally filtered by entity."""
    statement = (
        select(AuditLog)
        .options(joinedload(AuditLog.actor))
        .order_by(AuditLog.created_at.desc())
    )
    if entity_type:
        statement = statement.where(AuditLog.entity_type == entity_type)
    if entity_id:
        statement = statement.where(AuditLog.entity_id == entity_id)
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope(rows, total, page, page_size)
