"""Guardian accounts and learner access links (V3).

A guardian only ever reads: approved GuardianAccess rows feed
``can_view_learner``; every write path rejects the guardian role.
Re-requesting after revoke reopens the same row to pending.
"""
import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError
from app.core.security import hash_password
from app.models.learner import Learner
from app.models.training import GuardianAccess
from app.models.user import User
from app.schemas.training import GuardianAccessCreate, GuardianAccountCreate
from app.services.training_common import forbidden, is_staff, now_utc
from app.utils.audit import record_audit


def user_summary(user: User) -> dict:
    return {"id": user.id, "email": user.email, "full_name": user.full_name,
            "role": user.role, "is_active": user.is_active,
            "learner_id": user.learner_id,
            "created_at": user.created_at, "updated_at": user.updated_at}


def create_account(db: Session, payload: GuardianAccountCreate, actor: User) -> dict:
    """Create a guardian login (owner/staff route-gated); 409 on duplicate."""
    email = payload.email.lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        raise ConflictError("A user with this email already exists",
                            existing_id=existing.id)
    user = User(email=email, password_hash=hash_password(payload.password),
                full_name=payload.full_name, role="guardian", is_active=True)
    db.add(user)
    db.flush()
    record_audit(db, actor.id, "guardian_account.created", "user", user.id,
                 f"Guardian account {user.email} created")
    db.commit()
    db.refresh(user)
    return user_summary(user)


def access_payload(row: GuardianAccess) -> dict:
    return {
        "id": row.id,
        "learner_id": row.learner_id,
        "learner_name": row.learner.full_name if row.learner else None,
        "learner_code": row.learner.learner_code if row.learner else None,
        "guardian_user_id": row.guardian_user_id,
        "guardian_name": row.guardian_user.full_name if row.guardian_user else None,
        "guardian_email": row.guardian_user.email if row.guardian_user else None,
        "relationship": row.relationship_label,
        "access_status": row.access_status,
        "requested_by": row.requested_by,
        "approved_by": row.approved_by,
        "approved_at": row.approved_at,
        "revoked_at": row.revoked_at,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def create_access_request(
    db: Session, payload: GuardianAccessCreate, actor: User,
) -> dict:
    """Staff link any guardian; a guardian requests access for themselves."""
    if actor.role == "guardian":
        guardian_id = actor.id
    elif is_staff(actor):
        if payload.guardian_user_id is None:
            raise HTTPException(
                status_code=422, detail="guardian_user_id is required")
        guardian_id = payload.guardian_user_id
    else:
        raise forbidden("You do not have permission to perform this action")
    learner = db.get(Learner, payload.learner_id)
    if learner is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    guardian = db.get(User, guardian_id)
    if guardian is None or guardian.role != "guardian":
        raise HTTPException(status_code=422, detail="Guardian user not found")
    row = db.scalar(select(GuardianAccess).where(
        GuardianAccess.learner_id == learner.id,
        GuardianAccess.guardian_user_id == guardian.id))
    if row is not None and row.access_status == "approved":
        raise ConflictError("Guardian already has approved access to this learner",
                            existing_id=row.id)
    if row is None:
        row = GuardianAccess(learner_id=learner.id, guardian_user_id=guardian.id)
        db.add(row)
    # New or reopened (pending/revoked) request.
    row.relationship_label = payload.relationship
    row.access_status = "pending"
    row.requested_by = actor.id
    row.approved_by = None
    row.approved_at = None
    row.revoked_at = None
    db.flush()
    record_audit(db, actor.id, "guardian_access.requested", "guardian_access",
                 row.id,
                 f"Guardian access requested for {learner.full_name}",
                 {"learner_id": str(learner.id),
                  "guardian_user_id": str(guardian.id)})
    db.commit()
    db.refresh(row)
    return access_payload(row)


def access_requests_statement(status: str | None):
    stmt = select(GuardianAccess).order_by(GuardianAccess.created_at.desc())
    if status:
        stmt = stmt.where(GuardianAccess.access_status == status)
    return stmt


def approve_access(db: Session, row: GuardianAccess, actor: User) -> dict:
    row.access_status = "approved"
    row.approved_by = actor.id
    row.approved_at = now_utc()
    row.revoked_at = None
    db.flush()
    record_audit(db, actor.id, "guardian_access.approved", "guardian_access",
                 row.id, "Guardian access approved",
                 {"learner_id": str(row.learner_id),
                  "guardian_user_id": str(row.guardian_user_id)})
    db.commit()
    db.refresh(row)
    return access_payload(row)


def revoke_access(db: Session, row: GuardianAccess, actor: User) -> dict:
    row.access_status = "revoked"
    row.revoked_at = now_utc()
    db.flush()
    record_audit(db, actor.id, "guardian_access.revoked", "guardian_access",
                 row.id, "Guardian access revoked",
                 {"learner_id": str(row.learner_id),
                  "guardian_user_id": str(row.guardian_user_id)})
    db.commit()
    db.refresh(row)
    return access_payload(row)


def linked_learners(db: Session, viewer: User) -> list[dict]:
    """Guardian: own approved links. Staff/owner: all approved links."""
    stmt = (select(GuardianAccess)
            .where(GuardianAccess.access_status == "approved")
            .order_by(GuardianAccess.approved_at.desc()))
    if viewer.role == "guardian":
        stmt = stmt.where(GuardianAccess.guardian_user_id == viewer.id)
    elif not is_staff(viewer):
        raise forbidden()
    rows = []
    for row in db.scalars(stmt):
        rows.append({
            "id": row.id,
            "learner_id": row.learner_id,
            "learner_code": row.learner.learner_code if row.learner else None,
            "full_name": row.learner.full_name if row.learner else None,
            "relationship": row.relationship_label,
            "approved_at": row.approved_at,
            "guardian_user_id": row.guardian_user_id,
            "guardian_name": (row.guardian_user.full_name
                              if row.guardian_user else None),
        })
    return rows
