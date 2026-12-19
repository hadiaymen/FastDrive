"""Digital enrollment form + signature routes."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_staff
from app.models.user import User
from app.schemas.enrollment import EnrollmentFormOut, SignRequest, SignatureSummary
from app.services import enrollment_service, form_service

router = APIRouter(tags=["forms"])


def _load_enrollment(db: Session, enrollment_id: uuid.UUID):
    enrollment = enrollment_service.get_enrollment(db, enrollment_id)
    if enrollment is None:
        raise HTTPException(status_code=404, detail="Enrollment not found")
    return enrollment


def _authorize_enrollment_access(current_user: User, enrollment) -> None:
    """Staff any enrollment; learners only their own."""
    if current_user.role in ("owner", "office_staff"):
        return
    if current_user.role == "learner" and current_user.learner_id == enrollment.learner_id:
        return
    raise HTTPException(
        status_code=403, detail="You do not have permission to access this enrollment form"
    )


@router.post(
    "/enrollments/{enrollment_id}/form",
    response_model=EnrollmentFormOut,
    status_code=status.HTTP_201_CREATED,
)
def generate_form(
    enrollment_id: uuid.UUID, db: Session = Depends(get_db), actor: User = Depends(require_staff)
) -> dict:
    """Generate the enrollment form snapshot (409 once signed)."""
    enrollment = _load_enrollment(db, enrollment_id)
    form = form_service.generate_form(db, enrollment, actor)
    data = EnrollmentFormOut.model_validate(form).model_dump()
    data["signature"] = form.signature
    return data


@router.get("/enrollments/{enrollment_id}/form", response_model=EnrollmentFormOut)
def get_form(
    enrollment_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """View the generated form + signature summary (404 if not generated)."""
    enrollment = _load_enrollment(db, enrollment_id)
    _authorize_enrollment_access(current_user, enrollment)
    form = form_service.get_form(db, enrollment_id)
    if form is None:
        raise HTTPException(status_code=404, detail="Enrollment form has not been generated yet")
    data = EnrollmentFormOut.model_validate(form).model_dump()
    data["signature"] = form.signature
    return data


@router.post(
    "/enrollments/{enrollment_id}/sign",
    response_model=SignatureSummary,
    status_code=status.HTTP_201_CREATED,
)
def sign_enrollment(
    enrollment_id: uuid.UUID,
    payload: SignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Sign the form once (staff or the owning learner)."""
    enrollment = _load_enrollment(db, enrollment_id)
    _authorize_enrollment_access(current_user, enrollment)
    return form_service.sign_enrollment(db, enrollment, payload, current_user)
