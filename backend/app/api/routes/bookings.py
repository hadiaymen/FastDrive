"""Booking + availability + lessons routes (thin; logic in services)."""
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_staff
from app.models.scheduling import BookingHistory
from app.models.user import User
from app.repositories import scheduling_repository
from app.schemas.common import Page
from app.schemas.scheduling import (
    BookingAction, BookingCancel, BookingCreate, BookingHistoryOut, BookingOut,
    BookingReschedule, BookingUpdate,
)
from app.services import booking_service
from app.services.scheduling_common import booking_payload
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["bookings"])


def _get_or_404(db: Session, booking_id: uuid.UUID):
    booking = booking_service.get_booking(db, booking_id)
    if booking is None:
        raise HTTPException(status_code=404, detail="Booking not found")
    return booking


@router.get("/bookings", response_model=Page[BookingOut])
def list_bookings(
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    instructor_id: uuid.UUID | None = None,
    vehicle_id: uuid.UUID | None = None,
    learner_id: uuid.UUID | None = None,
    course_id: uuid.UUID | None = None,
    status_filter: str | None = Query(None, alias="status"),
    search: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """List bookings; learner/instructor are scoped automatically."""
    statement = scheduling_repository.bookings_statement(
        db, current_user, start_datetime=start_datetime,
        end_datetime=end_datetime, instructor_id=instructor_id,
        vehicle_id=vehicle_id, learner_id=learner_id, course_id=course_id,
        status=status_filter, search=search)
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope([booking_payload(r) for r in rows], total, page, page_size)


@router.post("/bookings", response_model=BookingOut,
             status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: BookingCreate, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> dict:
    """Create a booking (owner/office staff)."""
    return booking_payload(booking_service.create_booking(db, payload, actor))


@router.get("/bookings/{booking_id}", response_model=BookingOut)
def get_booking(
    booking_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """One booking (staff, owning learner, or assigned instructor)."""
    booking = _get_or_404(db, booking_id)
    booking_service.assert_booking_visible(db, booking, current_user)
    return booking_payload(booking)


@router.patch("/bookings/{booking_id}", response_model=BookingOut)
def update_booking(
    booking_id: uuid.UUID, payload: BookingUpdate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Edit booking resources/details/status (staff; time via reschedule)."""
    booking = _get_or_404(db, booking_id)
    return booking_payload(booking_service.update_booking(db, booking, payload, actor))


@router.post("/bookings/{booking_id}/cancel", response_model=BookingOut)
def cancel_booking(
    booking_id: uuid.UUID, payload: BookingCancel,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Staff cancel outright; learner/instructor submit a request."""
    booking = _get_or_404(db, booking_id)
    return booking_payload(
        booking_service.cancel_booking(db, booking, payload, current_user))


@router.post("/bookings/{booking_id}/reschedule", response_model=BookingOut)
def reschedule_booking(
    booking_id: uuid.UUID, payload: BookingReschedule,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Reschedule a booking (owner/office staff)."""
    booking = _get_or_404(db, booking_id)
    return booking_payload(
        booking_service.reschedule_booking(db, booking, payload, actor))


@router.post("/bookings/{booking_id}/complete", response_model=BookingOut)
def complete_booking(
    booking_id: uuid.UUID, payload: BookingAction,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Complete a lesson (staff or assigned instructor)."""
    booking = _get_or_404(db, booking_id)
    return booking_payload(
        booking_service.complete_booking(db, booking, payload, current_user))


@router.post("/bookings/{booking_id}/no-show", response_model=BookingOut)
def no_show_booking(
    booking_id: uuid.UUID, payload: BookingAction,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Mark a lesson no-show (staff or assigned instructor)."""
    booking = _get_or_404(db, booking_id)
    return booking_payload(
        booking_service.no_show_booking(db, booking, payload, current_user))


@router.get("/bookings/{booking_id}/history", response_model=list[BookingHistoryOut])
def booking_history(
    booking_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[BookingHistory]:
    """Preserved change history for a booking."""
    booking = _get_or_404(db, booking_id)
    booking_service.assert_booking_visible(db, booking, current_user)
    return list(db.scalars(
        select(BookingHistory).where(BookingHistory.booking_id == booking.id)
        .order_by(BookingHistory.created_at)))


# --- lessons aliases ---------------------------------------------------------
@router.get("/lessons", response_model=Page[BookingOut])
def list_lessons(
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    instructor_id: uuid.UUID | None = None,
    vehicle_id: uuid.UUID | None = None,
    learner_id: uuid.UUID | None = None,
    course_id: uuid.UUID | None = None,
    status_filter: str | None = Query(None, alias="status"),
    search: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Lessons are bookings; same scoped list as GET /bookings."""
    return list_bookings(
        start_datetime, end_datetime, instructor_id, vehicle_id, learner_id,
        course_id, status_filter, search, page, page_size, db, current_user)


@router.post("/lessons/{booking_id}/complete", response_model=BookingOut)
def complete_lesson(
    booking_id: uuid.UUID, payload: BookingAction,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Alias of POST /bookings/{id}/complete."""
    return complete_booking(booking_id, payload, db, current_user)


@router.post("/lessons/{booking_id}/no-show", response_model=BookingOut)
def no_show_lesson(
    booking_id: uuid.UUID, payload: BookingAction,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Alias of POST /bookings/{id}/no-show."""
    return no_show_booking(booking_id, payload, db, current_user)


# --- availability ------------------------------------------------------------
def _availability(db: Session, current_user: User, **kwargs) -> dict:
    return booking_service.availability_search(db, current_user, **kwargs)


@router.get("/availability")
def availability(
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    learner_id: uuid.UUID | None = None,
    enrollment_id: uuid.UUID | None = None,
    course_id: uuid.UUID | None = None,
    vehicle_type: str | None = None,
    preferred_instructor_gender: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Instructor/vehicle availability + slot search for a range."""
    return _availability(
        db, current_user, start=start_datetime, end=end_datetime,
        learner_id=learner_id, enrollment_id=enrollment_id, course_id=course_id,
        vehicle_type=vehicle_type, preferred_gender=preferred_instructor_gender)


@router.get("/availability/instructors")
def availability_instructors(
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    learner_id: uuid.UUID | None = None,
    enrollment_id: uuid.UUID | None = None,
    course_id: uuid.UUID | None = None,
    vehicle_type: str | None = None,
    preferred_instructor_gender: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list:
    """Instructor availability entries only."""
    result = _availability(
        db, current_user, start=start_datetime, end=end_datetime,
        learner_id=learner_id, enrollment_id=enrollment_id, course_id=course_id,
        vehicle_type=vehicle_type, preferred_gender=preferred_instructor_gender)
    return result["instructors"]


@router.get("/availability/vehicles")
def availability_vehicles(
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    learner_id: uuid.UUID | None = None,
    enrollment_id: uuid.UUID | None = None,
    course_id: uuid.UUID | None = None,
    vehicle_type: str | None = None,
    preferred_instructor_gender: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list:
    """Vehicle availability entries only."""
    result = _availability(
        db, current_user, start=start_datetime, end=end_datetime,
        learner_id=learner_id, enrollment_id=enrollment_id, course_id=course_id,
        vehicle_type=vehicle_type, preferred_gender=preferred_instructor_gender)
    return result["vehicles"]


@router.get("/availability/slots")
def availability_slots(
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    learner_id: uuid.UUID | None = None,
    enrollment_id: uuid.UUID | None = None,
    course_id: uuid.UUID | None = None,
    vehicle_type: str | None = None,
    preferred_instructor_gender: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Slot search results only."""
    result = _availability(
        db, current_user, start=start_datetime, end=end_datetime,
        learner_id=learner_id, enrollment_id=enrollment_id, course_id=course_id,
        vehicle_type=vehicle_type, preferred_gender=preferred_instructor_gender)
    return {
        "slots": result["slots"],
        "alternative_slots": result["alternative_slots"],
        "preference_warning": result["preference_warning"],
        "lesson_duration_minutes": result["lesson_duration_minutes"],
        "vehicle_type": result["vehicle_type"],
        "course_id": result["course_id"],
    }
