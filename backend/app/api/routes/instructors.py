"""Instructor routes: staff manage; instructor sees own record only."""
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_staff
from app.models.scheduling import Booking, InstructorBreak, InstructorLeave
from app.models.user import User
from app.repositories import scheduling_repository
from app.schemas.common import Page
from app.schemas.scheduling import (
    AvailabilityOut, AvailabilityReplace, BreakIn, BreakOut, BookingOut,
    InstructorCreate, InstructorOut, InstructorUpdate, LeaveIn, LeaveOut,
    LeaveUpdate,
)
from app.services import resource_service
from app.services.scheduling_common import (
    booking_payload, instructor_payload, is_staff, school_tz, to_utc,
)
from app.utils.audit import record_audit
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["instructors"])


def _get_or_404(db: Session, instructor_id: uuid.UUID):
    instructor = resource_service.get_instructor(db, instructor_id)
    if instructor is None:
        raise HTTPException(status_code=404, detail="Instructor not found")
    return instructor


@router.get("/instructors", response_model=Page[InstructorOut])
def list_instructors(
    search: str | None = None,
    is_active: bool | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """List instructors (instructor role: own record only; learner: 403)."""
    if current_user.role == "learner":
        raise HTTPException(
            status_code=403, detail="You do not have permission to perform this action")
    statement = scheduling_repository.instructors_statement(
        current_user, db, search=search, is_active=is_active)
    rows, total = paginate(db, statement, page, page_size)
    items = [instructor_payload(db, row, current_user) for row in rows]
    return list_envelope(items, total, page, page_size)


@router.post("/instructors", response_model=InstructorOut,
             status_code=status.HTTP_201_CREATED)
def create_instructor(
    payload: InstructorCreate, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> dict:
    """Create an instructor (owner/office staff)."""
    instructor = resource_service.create_instructor(db, payload, actor)
    return instructor_payload(db, instructor, actor)


@router.get("/instructors/{instructor_id}", response_model=InstructorOut)
def get_instructor(
    instructor_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """One instructor; gender visible to staff only."""
    instructor = _get_or_404(db, instructor_id)
    resource_service.assert_instructor_visible(db, instructor, current_user)
    return instructor_payload(db, instructor, current_user)


@router.patch("/instructors/{instructor_id}", response_model=InstructorOut)
def update_instructor(
    instructor_id: uuid.UUID, payload: InstructorUpdate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Update an instructor (owner/office staff)."""
    instructor = _get_or_404(db, instructor_id)
    instructor = resource_service.update_instructor(db, instructor, payload, actor)
    return instructor_payload(db, instructor, actor)


@router.get("/instructors/{instructor_id}/availability",
            response_model=list[AvailabilityOut])
def get_availability(
    instructor_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    """Weekly availability windows."""
    instructor = _get_or_404(db, instructor_id)
    resource_service.assert_instructor_visible(db, instructor, current_user)
    return instructor_payload(db, instructor, current_user)["availability"]


@router.put("/instructors/{instructor_id}/availability",
            response_model=list[AvailabilityOut])
def replace_availability(
    instructor_id: uuid.UUID, payload: AvailabilityReplace,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> list[dict]:
    """Replace weekly availability (owner/office staff)."""
    instructor = _get_or_404(db, instructor_id)
    resource_service._replace_availability(db, instructor, payload.availability)
    db.flush()
    record_audit(db, actor.id, "instructor.availability_updated", "instructor",
                 instructor.id,
                 f"Availability updated for {instructor.full_name}")
    db.commit()
    instructor = _get_or_404(db, instructor_id)
    return instructor_payload(db, instructor, actor)["availability"]


@router.post("/instructors/{instructor_id}/breaks", response_model=BreakOut,
             status_code=status.HTTP_201_CREATED)
def create_break(
    instructor_id: uuid.UUID, payload: BreakIn,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> InstructorBreak:
    """Add a recurring (weekday) or one-off (break_date) break."""
    instructor = _get_or_404(db, instructor_id)
    brk = InstructorBreak(
        instructor_id=instructor.id, weekday=payload.weekday,
        break_date=payload.break_date, start_time=payload.start_time,
        end_time=payload.end_time, reason=payload.reason)
    db.add(brk)
    db.flush()
    record_audit(db, actor.id, "instructor.break_created", "instructor",
                 instructor.id, f"Break added for {instructor.full_name}")
    db.commit()
    db.refresh(brk)
    return brk


@router.delete("/instructors/{instructor_id}/breaks/{break_id}",
               status_code=status.HTTP_204_NO_CONTENT)
def delete_break(
    instructor_id: uuid.UUID, break_id: uuid.UUID,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> None:
    """Delete a break."""
    instructor = _get_or_404(db, instructor_id)
    brk = db.get(InstructorBreak, break_id)
    if brk is None or brk.instructor_id != instructor.id:
        raise HTTPException(status_code=404, detail="Break not found")
    db.delete(brk)
    record_audit(db, actor.id, "instructor.break_deleted", "instructor",
                 instructor.id, f"Break deleted for {instructor.full_name}")
    db.commit()


@router.get("/instructors/{instructor_id}/leave", response_model=list[LeaveOut])
def list_leave(
    instructor_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    """Leave records for an instructor."""
    instructor = _get_or_404(db, instructor_id)
    resource_service.assert_instructor_visible(db, instructor, current_user)
    return instructor_payload(db, instructor, current_user)["leave"]


@router.post("/instructors/{instructor_id}/leave", response_model=LeaveOut,
             status_code=status.HTTP_201_CREATED)
def create_leave(
    instructor_id: uuid.UUID, payload: LeaveIn,
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> InstructorLeave:
    """Add leave. Staff may set approval; an instructor's own request is
    always created pending (availability-change request)."""
    instructor = _get_or_404(db, instructor_id)
    if is_staff(current_user):
        approval = payload.approval_status.value if payload.approval_status else "approved"
    elif current_user.role == "instructor" and instructor.user_id == current_user.id:
        approval = "pending"
    else:
        raise HTTPException(
            status_code=403, detail="You do not have permission to perform this action")
    tz = school_tz(db)
    leave = InstructorLeave(
        instructor_id=instructor.id,
        start_datetime=to_utc(payload.start_datetime, tz),
        end_datetime=to_utc(payload.end_datetime, tz),
        reason=payload.reason, approval_status=approval)
    db.add(leave)
    db.flush()
    record_audit(db, current_user.id, "instructor.leave_created", "instructor",
                 instructor.id,
                 f"Leave ({approval}) added for {instructor.full_name}")
    db.commit()
    db.refresh(leave)
    return leave


@router.patch("/instructors/{instructor_id}/leave/{leave_id}", response_model=LeaveOut)
def update_leave(
    instructor_id: uuid.UUID, leave_id: uuid.UUID, payload: LeaveUpdate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> InstructorLeave:
    """Update/approve/reject leave (owner/office staff)."""
    instructor = _get_or_404(db, instructor_id)
    leave = db.get(InstructorLeave, leave_id)
    if leave is None or leave.instructor_id != instructor.id:
        raise HTTPException(status_code=404, detail="Leave not found")
    tz = school_tz(db)
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("start_datetime") is not None:
        leave.start_datetime = to_utc(changes["start_datetime"], tz)
    if changes.get("end_datetime") is not None:
        leave.end_datetime = to_utc(changes["end_datetime"], tz)
    if leave.end_datetime <= leave.start_datetime:
        raise HTTPException(
            status_code=422, detail="end_datetime must be after start_datetime")
    if "reason" in changes:
        leave.reason = changes["reason"]
    if changes.get("approval_status") is not None:
        leave.approval_status = changes["approval_status"].value
    db.flush()
    record_audit(db, actor.id, "instructor.leave_updated", "instructor",
                 instructor.id,
                 f"Leave updated for {instructor.full_name} ({leave.approval_status})")
    db.commit()
    db.refresh(leave)
    return leave


@router.get("/instructors/{instructor_id}/schedule", response_model=Page[BookingOut])
def instructor_schedule(
    instructor_id: uuid.UUID,
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    status_filter: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Bookings for an instructor (staff, or the instructor themselves)."""
    instructor = _get_or_404(db, instructor_id)
    resource_service.assert_instructor_visible(db, instructor, current_user)
    statement = scheduling_repository.bookings_statement(
        db, current_user, start_datetime=start_datetime,
        end_datetime=end_datetime, instructor_id=instructor.id,
        status=status_filter)
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope([booking_payload(r) for r in rows], total, page, page_size)
