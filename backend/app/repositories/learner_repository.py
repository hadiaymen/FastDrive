"""Learner database queries."""
import uuid

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.enrollment import Enrollment
from app.models.learner import Learner
from app.models.trial_lesson import TrialLesson


def get_learner(db: Session, learner_id: uuid.UUID) -> Learner | None:
    """Fetch one learner with profile relations loaded."""
    return db.scalar(
        select(Learner)
        .options(
            joinedload(Learner.assigned_staff),
            joinedload(Learner.source_enquiry),
            selectinload(Learner.enrollments).joinedload(Enrollment.course),
            selectinload(Learner.enrollments).joinedload(Enrollment.learner),
            selectinload(Learner.documents),
            selectinload(Learner.trial_lessons),
        )
        .where(Learner.id == learner_id)
    )


def list_learners_statement(search: str | None, status: str | None,
                            course_id: uuid.UUID | None):
    """Build the filtered learner list statement (newest first)."""
    statement = (
        select(Learner)
        .options(joinedload(Learner.assigned_staff))
        .order_by(Learner.created_at.desc())
    )
    if search:
        pattern = f"%{search}%"
        statement = statement.where(
            or_(
                Learner.full_name.ilike(pattern),
                Learner.phone_number.ilike(pattern),
                Learner.learner_code.ilike(pattern),
            )
        )
    if status:
        statement = statement.where(Learner.status == status)
    if course_id:
        statement = statement.join(Enrollment, Enrollment.learner_id == Learner.id).where(
            Enrollment.course_id == course_id
        ).distinct()
    return statement


def find_active_duplicate(db: Session, phone_number: str) -> Learner | None:
    """Existing non-cancelled learner with this phone number."""
    return db.scalar(
        select(Learner)
        .where(Learner.phone_number == phone_number, Learner.status != "cancelled")
        .order_by(Learner.created_at.desc())
    )


def list_learner_trials(db: Session, learner: Learner) -> list[TrialLesson]:
    """Trial history for a learner profile.

    Includes trials recorded against the learner directly AND trials recorded
    against the source enquiry before conversion (spec §5/§6: trial history
    must be retained and visible on the learner profile).
    """
    conditions = [TrialLesson.learner_id == learner.id]
    if learner.enquiry_id is not None:
        conditions.append(TrialLesson.enquiry_id == learner.enquiry_id)
    return list(
        db.scalars(
            select(TrialLesson)
            .where(or_(*conditions))
            .order_by(TrialLesson.created_at.desc())
        )
    )
