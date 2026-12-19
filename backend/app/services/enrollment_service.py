"""Enrollment logic: price snapshot, discount, duplicate + age rules."""
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ConflictError
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.learner import Learner
from app.models.user import User
from app.schemas.enrollment import EnrollmentCreate, EnrollmentUpdate
from app.utils.audit import record_audit
from app.utils.codes import next_code

ACTIVE_ENROLLMENT_STATUSES = ("draft", "pending_documents", "pending_signature", "confirmed")


def get_enrollment(db: Session, enrollment_id) -> Enrollment | None:
    """Fetch an enrollment with learner/course/form/signature loaded."""
    return db.scalar(
        select(Enrollment)
        .options(
            joinedload(Enrollment.learner),
            joinedload(Enrollment.course),
            joinedload(Enrollment.enrollment_form),
            joinedload(Enrollment.signature_record),
        )
        .where(Enrollment.id == enrollment_id)
    )


def create_enrollment(db: Session, payload: EnrollmentCreate, actor: User) -> Enrollment:
    """Enroll a learner, snapshotting the course price.

    Validates: learner/course exist (404), discount within price (422),
    configurable minimum-age eligibility when DOB is known (422), and no
    duplicate active enrollment for the same course (409).
    """
    learner = db.get(Learner, payload.learner_id)
    if learner is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    course = db.get(Course, payload.course_id)
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    if payload.discount_paise > course.price_paise:
        raise HTTPException(status_code=422, detail="Discount cannot exceed the course price")
    if learner.age is not None and learner.age < course.min_age_years:
        raise HTTPException(
            status_code=422,
            detail=f"Learner is {learner.age}; {course.name} requires a minimum age of "
                   f"{course.min_age_years} years",
        )
    duplicate = db.scalar(
        select(Enrollment).where(
            Enrollment.learner_id == learner.id,
            Enrollment.course_id == course.id,
            Enrollment.status.in_(ACTIVE_ENROLLMENT_STATUSES),
        )
    )
    if duplicate is not None:
        raise ConflictError(
            f"Learner already has an active enrollment for {course.name} "
            f"({duplicate.enrollment_code})",
            existing_id=duplicate.id,
        )
    enrollment = Enrollment(
        enrollment_code=next_code(db, Enrollment, Enrollment.enrollment_code, "ENR"),
        learner_id=learner.id,
        course_id=course.id,
        course_price_paise=course.price_paise,
        discount_paise=payload.discount_paise,
        final_fee_paise=course.price_paise - payload.discount_paise,
        payment_status=payload.payment_status.value,
        status=payload.status.value,
    )
    db.add(enrollment)
    db.flush()
    record_audit(db, actor.id, "enrollment.created", "enrollment", enrollment.id,
                 f"Enrollment {enrollment.enrollment_code}: {learner.full_name} -> {course.name} "
                 f"(final fee {enrollment.final_fee_paise} paise)",
                 {"learner_id": str(learner.id), "course_id": str(course.id)})
    db.commit()
    return get_enrollment(db, enrollment.id)


def update_enrollment(
    db: Session, enrollment: Enrollment, payload: EnrollmentUpdate, actor: User
) -> Enrollment:
    """Update status/payment/discount; discount recomputes the final fee.

    Discount changes are allowed while the enrollment is not cancelled
    (and are audited); a cancelled enrollment's fee is frozen.
    """
    changes = payload.model_dump(exclude_unset=True)
    if "discount_paise" in changes and changes["discount_paise"] is not None:
        if enrollment.status == "cancelled":
            raise HTTPException(
                status_code=422, detail="Cannot change the discount of a cancelled enrollment"
            )
        if changes["discount_paise"] > enrollment.course_price_paise:
            raise HTTPException(status_code=422, detail="Discount cannot exceed the course price")
        enrollment.discount_paise = changes["discount_paise"]
        enrollment.final_fee_paise = enrollment.course_price_paise - enrollment.discount_paise
    old_status = enrollment.status
    for field in ("status", "payment_status"):
        if field in changes and changes[field] is not None:
            setattr(enrollment, field, changes[field].value)
    db.flush()
    record_audit(db, actor.id, "enrollment.updated", "enrollment", enrollment.id,
                 f"Enrollment {enrollment.enrollment_code} updated "
                 f"(status {old_status} -> {enrollment.status}, "
                 f"payment {enrollment.payment_status}, final fee {enrollment.final_fee_paise} paise)",
                 {"fields": sorted(changes.keys())})
    db.commit()
    return get_enrollment(db, enrollment.id)
