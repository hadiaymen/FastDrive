"""Scheduling queries: role-scoped booking/instructor/vehicle lists."""
import uuid
from datetime import datetime

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.learner import Learner
from app.models.scheduling import Booking, Instructor, Vehicle
from app.models.user import User
from app.services.scheduling_common import instructor_for_user, is_staff

BOOKING_LOADS = (
    joinedload(Booking.learner), joinedload(Booking.enrollment),
    joinedload(Booking.course), joinedload(Booking.instructor),
    joinedload(Booking.vehicle), joinedload(Booking.creator),
)


def bookings_statement(
    db: Session, viewer: User, *,
    start_datetime: datetime | None = None,
    end_datetime: datetime | None = None,
    instructor_id: uuid.UUID | None = None,
    vehicle_id: uuid.UUID | None = None,
    learner_id: uuid.UUID | None = None,
    course_id: uuid.UUID | None = None,
    status: str | None = None,
    search: str | None = None,
):
    """Booking list query, automatically scoped for learner/instructor."""
    statement = (
        select(Booking).options(*BOOKING_LOADS)
        .join(Learner, Booking.learner_id == Learner.id)
        .join(Instructor, Booking.instructor_id == Instructor.id)
        .join(Vehicle, Booking.vehicle_id == Vehicle.id)
        .order_by(Booking.start_datetime)
    )
    if viewer.role == "learner":
        statement = statement.where(Booking.learner_id == viewer.learner_id)
    elif viewer.role == "instructor":
        instructor = instructor_for_user(db, viewer)
        statement = statement.where(
            Booking.instructor_id == (instructor.id if instructor else None))
    if start_datetime is not None:
        statement = statement.where(Booking.end_datetime > start_datetime)
    if end_datetime is not None:
        statement = statement.where(Booking.start_datetime < end_datetime)
    if instructor_id is not None:
        statement = statement.where(Booking.instructor_id == instructor_id)
    if vehicle_id is not None:
        statement = statement.where(Booking.vehicle_id == vehicle_id)
    if learner_id is not None:
        statement = statement.where(Booking.learner_id == learner_id)
    if course_id is not None:
        statement = statement.where(Booking.course_id == course_id)
    if status:
        statement = statement.where(Booking.status == status)
    if search:
        pattern = f"%{search.strip()}%"
        statement = statement.where(or_(
            Booking.booking_code.ilike(pattern),
            Learner.full_name.ilike(pattern),
            Learner.learner_code.ilike(pattern),
            Instructor.full_name.ilike(pattern),
            Vehicle.registration_number.ilike(pattern),
        ))
    return statement


def instructors_statement(viewer: User, db: Session, search: str | None = None,
                          is_active: bool | None = None):
    """Instructor list query; instructor role sees only their own record."""
    statement = (
        select(Instructor)
        .options(selectinload(Instructor.availability),
                 selectinload(Instructor.breaks), selectinload(Instructor.leave))
        .order_by(Instructor.full_name)
    )
    if viewer.role == "instructor":
        statement = statement.where(Instructor.user_id == viewer.id)
    if search:
        pattern = f"%{search.strip()}%"
        statement = statement.where(or_(
            Instructor.full_name.ilike(pattern),
            Instructor.instructor_code.ilike(pattern)))
    if is_active is not None:
        statement = statement.where(Instructor.is_active.is_(is_active))
    return statement


def vehicles_statement(search: str | None = None, vehicle_type: str | None = None,
                       status: str | None = None):
    """Vehicle list query with optional filters."""
    statement = (
        select(Vehicle).options(joinedload(Vehicle.assigned_instructor))
        .order_by(Vehicle.vehicle_type, Vehicle.registration_number)
    )
    if search:
        pattern = f"%{search.strip()}%"
        statement = statement.where(or_(
            Vehicle.registration_number.ilike(pattern),
            Vehicle.vehicle_code.ilike(pattern),
            Vehicle.model.ilike(pattern)))
    if vehicle_type:
        statement = statement.where(Vehicle.vehicle_type == vehicle_type)
    if status and status != "booked":
        statement = statement.where(Vehicle.operational_status == status)
    return statement


def staff_or_403(user: User) -> None:
    """Raise 403 unless owner/office staff (helper for routes)."""
    if not is_staff(user):
        from fastapi import HTTPException
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to perform this action")
