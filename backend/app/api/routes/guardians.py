"""Guardian account + access-link routes (V3)."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_staff
from app.models.training import GuardianAccess
from app.models.user import User
from app.schemas.training import GuardianAccessCreate, GuardianAccountCreate
from app.services import guardian_service
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["guardians"])


@router.post("/guardians/accounts", status_code=status.HTTP_201_CREATED)
def create_guardian_account(
    payload: GuardianAccountCreate, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> dict:
    """Create a guardian login (owner/staff); duplicate email -> 409."""
    return guardian_service.create_account(db, payload, actor)


@router.post("/guardians/access-requests", status_code=status.HTTP_201_CREATED)
def create_access_request(
    payload: GuardianAccessCreate, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Staff link a guardian, or a guardian requests access themselves."""
    return guardian_service.create_access_request(db, payload, current_user)


@router.get("/guardians/access-requests")
def list_access_requests(
    status_filter: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), _: User = Depends(require_staff),
) -> dict:
    """All guardian access requests (owner/staff)."""
    rows, total = paginate(
        db, guardian_service.access_requests_statement(status_filter),
        page, page_size)
    return list_envelope(
        [guardian_service.access_payload(r) for r in rows], total, page, page_size)


def _access_or_404(db: Session, access_id: uuid.UUID) -> GuardianAccess:
    row = db.get(GuardianAccess, access_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Access request not found")
    return row


@router.patch("/guardians/access-requests/{access_id}/approve")
def approve_access(
    access_id: uuid.UUID, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> dict:
    """Approve guardian access (owner/staff, audited)."""
    return guardian_service.approve_access(db, _access_or_404(db, access_id), actor)


@router.patch("/guardians/access-requests/{access_id}/revoke")
def revoke_access(
    access_id: uuid.UUID, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> dict:
    """Revoke guardian access (owner/staff, audited)."""
    return guardian_service.revoke_access(db, _access_or_404(db, access_id), actor)


@router.get("/guardians/learners")
def guardian_learners(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> list:
    """Approved links: guardian sees own, staff/owner see all."""
    return guardian_service.linked_learners(db, current_user)
