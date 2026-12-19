"""Learner routes; learner role may read only its own profile."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_staff
from app.models.user import User
from app.repositories import learner_repository
from app.schemas.common import Page
from app.schemas.learner import LearnerCreate, LearnerDetail, LearnerOut, LearnerUpdate
from app.services import learner_service
from app.utils.audit import history_for
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["learners"])


@router.post("/learners", response_model=LearnerOut, status_code=status.HTTP_201_CREATED)
def create_learner(
    payload: LearnerCreate,
    force: bool = Query(False),
    db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
):
    """Create a learner (409 on duplicate phone unless ?force=true)."""
    return learner_service.create_learner(db, payload, actor, force=force)


@router.get("/learners", response_model=Page[LearnerOut])
def list_learners(
    search: str | None = None,
    status_filter: str | None = Query(None, alias="status"),
    course_id: uuid.UUID | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_staff),
) -> dict:
    """Search learners by name/phone/code; filter by status/course."""
    statement = learner_repository.list_learners_statement(search, status_filter, course_id)
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope(rows, total, page, page_size)


@router.get("/learners/{learner_id}", response_model=LearnerDetail)
def get_learner(
    learner_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Full learner profile; learners may view only their own record."""
    if current_user.role == "learner":
        if current_user.learner_id != learner_id:
            raise HTTPException(status_code=403, detail="You can only access your own record")
    elif current_user.role not in ("owner", "office_staff"):
        raise HTTPException(
            status_code=403, detail="You do not have permission to perform this action"
        )
    learner = learner_repository.get_learner(db, learner_id)
    if learner is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    data = LearnerOut.model_validate(learner).model_dump()
    data["enquiry"] = learner.source_enquiry
    data["enrollments"] = learner.enrollments
    data["documents"] = learner.documents
    data["trials"] = learner_repository.list_learner_trials(db, learner)
    data["history"] = history_for(db, "learner", learner.id)
    return data


@router.patch("/learners/{learner_id}", response_model=LearnerOut)
def update_learner(
    learner_id: uuid.UUID,
    payload: LearnerUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
):
    """Partially update a learner profile (staff only)."""
    learner = learner_repository.get_learner(db, learner_id)
    if learner is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    return learner_service.update_learner(db, learner, payload, actor)
