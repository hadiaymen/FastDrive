"""Dashboard statistics from real database queries."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models.document import LearnerDocument
from app.models.enquiry import Enquiry
from app.models.enrollment import Enrollment
from app.models.learner import Learner


def _count(db: Session, model, *conditions) -> int:
    return db.scalar(select(func.count()).select_from(model).where(*conditions)) or 0


def dashboard_stats(db: Session) -> dict:
    """Aggregate counts + latest registrations/enquiries (contract defs)."""
    recent_registrations = list(
        db.scalars(
            select(Learner)
            .options(joinedload(Learner.assigned_staff))
            .order_by(Learner.created_at.desc())
            .limit(5)
        )
    )
    recent_enquiries = list(
        db.scalars(
            select(Enquiry)
            .options(joinedload(Enquiry.interested_course), joinedload(Enquiry.registered_by))
            .order_by(Enquiry.created_at.desc())
            .limit(5)
        )
    )
    return {
        "total_enquiries": _count(db, Enquiry),
        "new_enquiries": _count(db, Enquiry, Enquiry.status == "new"),
        "registered_learners": _count(db, Learner, Learner.status == "registered"),
        "active_learners": _count(db, Learner, Learner.status == "active"),
        "pending_enrollments": _count(
            db, Enrollment,
            Enrollment.status.in_(["draft", "pending_documents", "pending_signature"]),
        ),
        "pending_documents": _count(
            db, LearnerDocument,
            LearnerDocument.verification_status.in_(
                ["uploaded", "under_review", "reupload_required"]
            ),
        ),
        "recent_registrations": recent_registrations,
        "recent_enquiries": recent_enquiries,
    }
