"""Trial-lesson routes (owner / office staff)."""
import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_staff
from app.models.trial_lesson import TrialLesson
from app.models.user import User
from app.schemas.common import Page
from app.schemas.trial import TrialCreate, TrialOut, TrialUpdate
from app.services import trial_service
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["trials"])


@router.post("/trials", response_model=TrialOut, status_code=status.HTTP_201_CREATED)
def create_trial(
    payload: TrialCreate, db: Session = Depends(get_db), actor: User = Depends(require_staff)
):
    """Create a trial lesson request."""
    return trial_service.create_trial(db, payload, actor)


@router.get("/trials", response_model=Page[TrialOut])
def list_trials(
    status_filter: str | None = Query(None, alias="status"),
    date_from: date | None = None,
    date_to: date | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_staff),
) -> dict:
    """List trials filtered by status/date range/search."""
    statement = select(TrialLesson).order_by(TrialLesson.created_at.desc())
    if status_filter:
        statement = statement.where(TrialLesson.status == status_filter)
    if date_from:
        statement = statement.where(TrialLesson.preferred_date >= date_from)
    if date_to:
        statement = statement.where(TrialLesson.preferred_date <= date_to)
    if search:
        pattern = f"%{search}%"
        statement = statement.where(
            or_(TrialLesson.prospect_name.ilike(pattern),
                TrialLesson.phone_number.ilike(pattern),
                TrialLesson.trial_code.ilike(pattern))
        )
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope(rows, total, page, page_size)


@router.get("/trials/{trial_id}", response_model=TrialOut)
def get_trial(
    trial_id: uuid.UUID, db: Session = Depends(get_db), _: User = Depends(require_staff)
):
    """Trial detail."""
    trial = db.get(TrialLesson, trial_id)
    if trial is None:
        raise HTTPException(status_code=404, detail="Trial lesson not found")
    return trial


@router.patch("/trials/{trial_id}", response_model=TrialOut)
def update_trial(
    trial_id: uuid.UUID,
    payload: TrialUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
):
    """Update trial status/feedback/learner interest."""
    trial = db.get(TrialLesson, trial_id)
    if trial is None:
        raise HTTPException(status_code=404, detail="Trial lesson not found")
    return trial_service.update_trial(db, trial, payload, actor)
