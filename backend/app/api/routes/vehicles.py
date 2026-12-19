"""Vehicle routes: staff manage; instructor read-only; learner no access."""
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_staff
from app.models.user import User
from app.repositories import scheduling_repository
from app.schemas.common import Page
from app.schemas.scheduling import (
    BookingOut, VehicleCreate, VehicleOut, VehicleStatusUpdate, VehicleUpdate,
)
from app.services import resource_service
from app.services.scheduling_common import booking_payload, vehicle_payload
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["vehicles"])


def _get_or_404(db: Session, vehicle_id: uuid.UUID):
    vehicle = resource_service.get_vehicle(db, vehicle_id)
    if vehicle is None:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    return vehicle


def _assert_can_read(user: User) -> None:
    if user.role == "learner":
        raise HTTPException(
            status_code=403, detail="You do not have permission to perform this action")


@router.get("/vehicles", response_model=Page[VehicleOut])
def list_vehicles(
    search: str | None = None,
    vehicle_type: str | None = None,
    status_filter: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """List fleet vehicles with derived display status."""
    _assert_can_read(current_user)
    statement = scheduling_repository.vehicles_statement(
        search=search, vehicle_type=vehicle_type, status=status_filter)
    rows, total = paginate(db, statement, page, page_size)
    items = [vehicle_payload(db, row) for row in rows]
    if status_filter == "booked":
        items = [item for item in items if item["status"] == "booked"]
        total = len(items)
    return list_envelope(items, total, page, page_size)


@router.post("/vehicles", response_model=VehicleOut,
             status_code=status.HTTP_201_CREATED)
def create_vehicle(
    payload: VehicleCreate, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> dict:
    """Create a vehicle (owner/office staff)."""
    vehicle = resource_service.create_vehicle(db, payload, actor)
    return vehicle_payload(db, vehicle)


@router.get("/vehicles/{vehicle_id}", response_model=VehicleOut)
def get_vehicle(
    vehicle_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """One vehicle."""
    _assert_can_read(current_user)
    return vehicle_payload(db, _get_or_404(db, vehicle_id))


@router.patch("/vehicles/{vehicle_id}", response_model=VehicleOut)
def update_vehicle(
    vehicle_id: uuid.UUID, payload: VehicleUpdate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Update a vehicle (owner/office staff)."""
    vehicle = _get_or_404(db, vehicle_id)
    vehicle = resource_service.update_vehicle(db, vehicle, payload, actor)
    return vehicle_payload(db, vehicle)


@router.patch("/vehicles/{vehicle_id}/status", response_model=VehicleOut)
def update_vehicle_status(
    vehicle_id: uuid.UUID, payload: VehicleStatusUpdate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Set manual operational status (never ``booked``; that is derived)."""
    vehicle = _get_or_404(db, vehicle_id)
    update = VehicleUpdate(
        operational_status=(payload.operational_status or payload.availability_status
                            or payload.status),
        notes=payload.notes)
    vehicle = resource_service.update_vehicle(db, vehicle, update, actor)
    return vehicle_payload(db, vehicle)


@router.get("/vehicles/{vehicle_id}/schedule", response_model=Page[BookingOut])
def vehicle_schedule(
    vehicle_id: uuid.UUID,
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    status_filter: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Bookings for a vehicle (staff/instructor; instructor sees own only)."""
    _assert_can_read(current_user)
    vehicle = _get_or_404(db, vehicle_id)
    statement = scheduling_repository.bookings_statement(
        db, current_user, start_datetime=start_datetime,
        end_datetime=end_datetime, vehicle_id=vehicle.id, status=status_filter)
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope([booking_payload(r) for r in rows], total, page, page_size)
