"""Enrollment routes; learner role is scoped to its own enrollments."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_staff
from app.models.enrollment import Enrollment
from app.models.learner import Learner
from app.models.user import User
from app.schemas.common import Page
from app.schemas.enrollment import (
    EnrollmentCreate, EnrollmentDetail, EnrollmentOut, EnrollmentUpdate,
)
from app.services import enrollment_service
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["enrollments"])


@router.post("/enrollments", response_model=EnrollmentOut, status_code=status.HTTP_201_CREATED)
def create_enrollment(
    payload: EnrollmentCreate, db: Session = Depends(get_db), actor: User = Depends(require_staff)
):
    """Enroll a learner in a course at the current (snapshot) price."""
    return enrollment_service.create_enrollment(db, payload, actor)


@router.get("/enrollments", response_model=Page[EnrollmentOut])
def list_enrollments(
    learner_id: uuid.UUID | None = None,
    status_filter: str | None = Query(None, alias="status"),
    payment_status: str | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """List enrollments; learners are forced to their own learner_id."""
    if current_user.role == "learner":
        learner_id = current_user.learner_id
    elif current_user.role not in ("owner", "office_staff"):
        raise HTTPException(
            status_code=403, detail="You do not have permission to perform this action"
        )
    statement = (
        select(Enrollment)
        .options(joinedload(Enrollment.learner), joinedload(Enrollment.course))
        .order_by(Enrollment.created_at.desc())
    )
    if learner_id:
        statement = statement.where(Enrollment.learner_id == learner_id)
    if status_filter:
        statement = statement.where(Enrollment.status == status_filter)
    if payment_status:
        statement = statement.where(Enrollment.payment_status == payment_status)
    if search:
        pattern = f"%{search}%"
        statement = statement.join(Learner, Learner.id == Enrollment.learner_id).where(
            or_(Learner.full_name.ilike(pattern),
                Enrollment.enrollment_code.ilike(pattern))
        )
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope(rows, total, page, page_size)


@router.get("/enrollments/{enrollment_id}", response_model=EnrollmentDetail)
def get_enrollment(
    enrollment_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Enrollment detail with form/signature summaries (own-record scoped)."""
    enrollment = enrollment_service.get_enrollment(db, enrollment_id)
    if enrollment is None:
        raise HTTPException(status_code=404, detail="Enrollment not found")
    if current_user.role == "learner":
        if current_user.learner_id != enrollment.learner_id:
            raise HTTPException(status_code=403, detail="You can only access your own record")
    elif current_user.role not in ("owner", "office_staff"):
        raise HTTPException(
            status_code=403, detail="You do not have permission to perform this action"
        )
    data = EnrollmentOut.model_validate(enrollment).model_dump()
    data["form"] = enrollment.enrollment_form
    data["signature"] = enrollment.signature_record
    return data


@router.patch("/enrollments/{enrollment_id}", response_model=EnrollmentOut)
def update_enrollment(
    enrollment_id: uuid.UUID,
    payload: EnrollmentUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
):
    """Update enrollment status/payment/discount (staff only)."""
    enrollment = enrollment_service.get_enrollment(db, enrollment_id)
    if enrollment is None:
        raise HTTPException(status_code=404, detail="Enrollment not found")
    return enrollment_service.update_enrollment(db, enrollment, payload, actor)
