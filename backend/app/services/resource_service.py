"""Instructor and vehicle management services (staff operations)."""
import logging
import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.exceptions import ConflictError
from app.models.scheduling import (
    Instructor, InstructorAvailability, InstructorBreak, InstructorLeave, Vehicle,
)
from app.models.user import User
from app.schemas.scheduling import (
    AvailabilityIn, BreakIn, InstructorCreate, InstructorUpdate, LeaveIn,
    VehicleCreate, VehicleUpdate,
)
from app.services.scheduling_common import (
    advisory_locks, is_staff, school_tz, to_utc,
)
from app.utils.audit import record_audit
from app.utils.codes import next_code

logger = logging.getLogger("fastdrive.scheduling")

_INSTRUCTOR_LOADS = (
    selectinload(Instructor.availability), selectinload(Instructor.breaks),
    selectinload(Instructor.leave),
)


def get_instructor(db: Session, instructor_id: uuid.UUID) -> Instructor | None:
    """Fetch instructor with availability/breaks/leave loaded."""
    return db.scalar(
        select(Instructor).options(*_INSTRUCTOR_LOADS)
        .where(Instructor.id == instructor_id))


def _validate_user_link(
    db: Session, user_id: uuid.UUID | None, exclude_instructor_id: uuid.UUID | None = None,
) -> None:
    if user_id is None:
        return
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    existing = db.scalar(select(Instructor).where(Instructor.user_id == user_id))
    if existing is not None and existing.id != exclude_instructor_id:
        raise ConflictError(
            f"User is already linked to instructor {existing.instructor_code}",
            existing_id=existing.id)


def _replace_availability(
    db: Session, instructor: Instructor, items: list[AvailabilityIn],
) -> None:
    instructor.availability = [
        InstructorAvailability(
            weekday=item.weekday, start_time=item.start_time,
            end_time=item.end_time, is_available=item.is_available)
        for item in items
    ]


def _replace_breaks(db: Session, instructor: Instructor, items: list[BreakIn]) -> None:
    instructor.breaks = [
        InstructorBreak(
            weekday=item.weekday, break_date=item.break_date,
            start_time=item.start_time, end_time=item.end_time, reason=item.reason)
        for item in items
    ]


def _make_leave(db: Session, item: LeaveIn, default_status: str) -> InstructorLeave:
    tz = school_tz(db)
    return InstructorLeave(
        start_datetime=to_utc(item.start_datetime, tz),
        end_datetime=to_utc(item.end_datetime, tz),
        reason=item.reason,
        approval_status=(item.approval_status.value if item.approval_status
                         else default_status))


def create_instructor(db: Session, payload: InstructorCreate, actor: User) -> Instructor:
    """Create instructor with optional availability/breaks/leave."""
    _validate_user_link(db, payload.user_id)
    advisory_locks(db, ["fastdrive:instructor-code"])
    instructor = Instructor(
        instructor_code=next_code(db, Instructor, Instructor.instructor_code, "INS"),
        user_id=payload.user_id, full_name=payload.full_name,
        contact_number=payload.contact_number, email=payload.email,
        gender=payload.gender.value if payload.gender else None,
        qualification=payload.qualification,
        vehicle_types=[v.value for v in payload.vehicle_types],
        is_active=payload.is_active,
    )
    db.add(instructor)
    db.flush()
    if payload.availability is not None:
        _replace_availability(db, instructor, payload.availability)
    if payload.breaks is not None:
        _replace_breaks(db, instructor, payload.breaks)
    if payload.leave is not None:
        instructor.leave = [_make_leave(db, item, "approved") for item in payload.leave]
    db.flush()
    record_audit(db, actor.id, "instructor.created", "instructor", instructor.id,
                 f"Instructor {instructor.instructor_code} {instructor.full_name} created")
    logger.info("instructor %s created by %s", instructor.instructor_code, actor.email)
    db.commit()
    return get_instructor(db, instructor.id)


def update_instructor(
    db: Session, instructor: Instructor, payload: InstructorUpdate, actor: User,
) -> Instructor:
    """Update instructor; nested arrays replace when provided."""
    changes = payload.model_dump(exclude_unset=True)
    if "user_id" in changes:
        _validate_user_link(db, changes["user_id"], exclude_instructor_id=instructor.id)
    for field in ("full_name", "user_id", "contact_number", "email",
                  "qualification", "is_active"):
        if field in changes:
            setattr(instructor, field, changes[field])
    if "gender" in changes:
        instructor.gender = changes["gender"].value if changes["gender"] else None
    if "vehicle_types" in changes and changes["vehicle_types"] is not None:
        instructor.vehicle_types = [v.value for v in changes["vehicle_types"]]
    if payload.availability is not None:
        _replace_availability(db, instructor, payload.availability)
    if payload.breaks is not None:
        _replace_breaks(db, instructor, payload.breaks)
    if payload.leave is not None:
        instructor.leave = [_make_leave(db, item, "approved") for item in payload.leave]
    db.flush()
    record_audit(db, actor.id, "instructor.updated", "instructor", instructor.id,
                 f"Instructor {instructor.instructor_code} {instructor.full_name} updated",
                 {"fields": sorted(changes.keys())})
    db.commit()
    return get_instructor(db, instructor.id)


def get_vehicle(db: Session, vehicle_id: uuid.UUID) -> Vehicle | None:
    """Fetch vehicle with assigned instructor loaded."""
    return db.scalar(
        select(Vehicle).options(joinedload(Vehicle.assigned_instructor))
        .where(Vehicle.id == vehicle_id))


def _operational_status(payload_status) -> str:
    """Validate a manual vehicle status (``booked`` is derived, never set)."""
    value = payload_status.value if hasattr(payload_status, "value") else payload_status
    if value == "booked":
        raise HTTPException(
            status_code=422,
            detail="Vehicle status cannot be set to booked; booked is derived "
                   "from active bookings")
    return value


def _validate_assigned_instructor(db: Session, instructor_id: uuid.UUID | None) -> None:
    if instructor_id is not None and db.get(Instructor, instructor_id) is None:
        raise HTTPException(status_code=404, detail="Assigned instructor not found")


def create_vehicle(db: Session, payload: VehicleCreate, actor: User) -> Vehicle:
    """Create a fleet vehicle."""
    existing = db.scalar(select(Vehicle).where(
        Vehicle.registration_number == payload.registration_number))
    if existing is not None:
        raise ConflictError(
            f"Vehicle {payload.registration_number} already exists "
            f"({existing.vehicle_code})", existing_id=existing.id)
    _validate_assigned_instructor(db, payload.assigned_instructor_id)
    status_value = payload.operational_status or payload.availability_status
    advisory_locks(db, ["fastdrive:vehicle-code"])
    vehicle = Vehicle(
        vehicle_code=next_code(db, Vehicle, Vehicle.vehicle_code, "VEH"),
        registration_number=payload.registration_number,
        vehicle_type=payload.vehicle_type.value,
        model=payload.model, transmission_type=payload.transmission_type,
        assigned_instructor_id=payload.assigned_instructor_id,
        operational_status=_operational_status(status_value) if status_value else "available",
        notes=payload.notes,
    )
    db.add(vehicle)
    db.flush()
    record_audit(db, actor.id, "vehicle.created", "vehicle", vehicle.id,
                 f"Vehicle {vehicle.vehicle_code} {vehicle.registration_number} created")
    logger.info("vehicle %s created by %s", vehicle.vehicle_code, actor.email)
    db.commit()
    return get_vehicle(db, vehicle.id)


def update_vehicle(
    db: Session, vehicle: Vehicle, payload: VehicleUpdate, actor: User,
) -> Vehicle:
    """Update vehicle fields/status."""
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("registration_number") and \
            changes["registration_number"] != vehicle.registration_number:
        existing = db.scalar(select(Vehicle).where(
            Vehicle.registration_number == changes["registration_number"]))
        if existing is not None:
            raise ConflictError(
                f"Vehicle {changes['registration_number']} already exists",
                existing_id=existing.id)
    if "assigned_instructor_id" in changes:
        _validate_assigned_instructor(db, changes["assigned_instructor_id"])
    for field in ("registration_number", "model", "transmission_type",
                  "assigned_instructor_id", "notes"):
        if field in changes:
            setattr(vehicle, field, changes[field])
    if changes.get("vehicle_type") is not None:
        vehicle.vehicle_type = changes["vehicle_type"].value
    status_value = changes.get("operational_status") or changes.get("availability_status")
    if status_value is not None:
        vehicle.operational_status = _operational_status(status_value)
    db.flush()
    record_audit(db, actor.id, "vehicle.updated", "vehicle", vehicle.id,
                 f"Vehicle {vehicle.vehicle_code} {vehicle.registration_number} updated "
                 f"(status {vehicle.operational_status})",
                 {"fields": sorted(changes.keys())})
    db.commit()
    return get_vehicle(db, vehicle.id)


def assert_instructor_visible(db: Session, instructor: Instructor, user: User) -> None:
    """Staff see all instructors; an instructor only their own record."""
    if is_staff(user):
        return
    if user.role == "instructor" and instructor.user_id == user.id:
        return
    raise HTTPException(
        status_code=403, detail="You do not have permission to perform this action")
