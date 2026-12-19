"""Enquiry routes (owner / office staff)."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_staff
from app.models.user import User
from app.repositories import enquiry_repository
from app.schemas.common import Page
from app.schemas.enquiry import (
    ConvertEnquiryRequest, EnquiryCreate, EnquiryDetail, EnquiryOut, EnquiryUpdate,
)
from app.schemas.learner import LearnerOut
from app.services import enquiry_service
from app.utils.audit import history_for
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["enquiries"])


@router.post("/enquiries", response_model=EnquiryOut, status_code=status.HTTP_201_CREATED)
def create_enquiry(
    payload: EnquiryCreate,
    force: bool = Query(False),
    db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
):
    """Create an enquiry (409 on open duplicate phone unless ?force=true)."""
    return enquiry_service.create_enquiry(db, payload, actor, force=force)


@router.get("/enquiries", response_model=Page[EnquiryOut])
def list_enquiries(
    search: str | None = None,
    status_filter: str | None = Query(None, alias="status"),
    source: str | None = None,
    course_id: uuid.UUID | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_staff),
) -> dict:
    """Search/filter enquiries by name, phone, status, source, course."""
    statement = enquiry_repository.list_enquiries_statement(search, status_filter, source, course_id)
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope(rows, total, page, page_size)


@router.get("/enquiries/{enquiry_id}", response_model=EnquiryDetail)
def get_enquiry(
    enquiry_id: uuid.UUID, db: Session = Depends(get_db), _: User = Depends(require_staff)
) -> dict:
    """Enquiry detail with history, converted learner and trials."""
    enquiry = enquiry_repository.get_enquiry(db, enquiry_id)
    if enquiry is None:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    data = EnquiryOut.model_validate(enquiry).model_dump()
    data["history"] = history_for(db, "enquiry", enquiry.id)
    data["converted_learner"] = enquiry.converted_learner
    data["trials"] = enquiry.trial_lessons
    return data


@router.patch("/enquiries/{enquiry_id}", response_model=EnquiryOut)
def update_enquiry(
    enquiry_id: uuid.UUID,
    payload: EnquiryUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
):
    """Partially update an enquiry, including status."""
    enquiry = enquiry_repository.get_enquiry(db, enquiry_id)
    if enquiry is None:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    return enquiry_service.update_enquiry(db, enquiry, payload, actor)


@router.post(
    "/enquiries/{enquiry_id}/convert",
    response_model=LearnerOut,
    status_code=status.HTTP_201_CREATED,
)
def convert_enquiry(
    enquiry_id: uuid.UUID,
    payload: ConvertEnquiryRequest | None = None,
    force: bool = Query(False),
    db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
):
    """Convert an enquiry to a learner, reusing captured data (201)."""
    enquiry = enquiry_repository.get_enquiry(db, enquiry_id)
    if enquiry is None:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    return enquiry_service.convert_enquiry(db, enquiry, payload, actor, force=force)
