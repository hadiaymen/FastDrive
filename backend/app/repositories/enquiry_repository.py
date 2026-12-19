"""Enquiry database queries."""
import uuid

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.enquiry import Enquiry


def get_enquiry(db: Session, enquiry_id: uuid.UUID) -> Enquiry | None:
    """Fetch one enquiry with course/staff/converted-learner loaded."""
    return db.scalar(
        select(Enquiry)
        .options(
            joinedload(Enquiry.interested_course),
            joinedload(Enquiry.registered_by),
            joinedload(Enquiry.converted_learner),
            joinedload(Enquiry.trial_lessons),
        )
        .where(Enquiry.id == enquiry_id)
    )


def list_enquiries_statement(search: str | None, status: str | None,
                             source: str | None, course_id: uuid.UUID | None):
    """Build the filtered enquiry list statement (newest first)."""
    statement = (
        select(Enquiry)
        .options(joinedload(Enquiry.interested_course), joinedload(Enquiry.registered_by))
        .order_by(Enquiry.created_at.desc())
    )
    if search:
        pattern = f"%{search}%"
        statement = statement.where(
            or_(Enquiry.full_name.ilike(pattern), Enquiry.phone_number.ilike(pattern))
        )
    if status:
        statement = statement.where(Enquiry.status == status)
    if source:
        statement = statement.where(Enquiry.source == source)
    if course_id:
        statement = statement.where(Enquiry.interested_course_id == course_id)
    return statement


def find_active_duplicate(db: Session, phone_number: str) -> Enquiry | None:
    """Existing open enquiry with this phone (not converted/not-interested)."""
    return db.scalar(
        select(Enquiry)
        .where(
            Enquiry.phone_number == phone_number,
            Enquiry.status.not_in(["converted", "not_interested"]),
        )
        .order_by(Enquiry.created_at.desc())
    )
