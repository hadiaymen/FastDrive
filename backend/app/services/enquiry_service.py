"""Enquiry business logic: create, update, duplicate guard, conversion."""
import uuid

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError
from app.models.course import Course
from app.models.enquiry import Enquiry
from app.models.learner import Learner
from app.models.user import User
from app.repositories import enquiry_repository, learner_repository
from app.schemas.enquiry import ConvertEnquiryRequest, EnquiryCreate, EnquiryUpdate
from app.utils.audit import record_audit
from app.utils.codes import next_code


def create_enquiry(db: Session, payload: EnquiryCreate, actor: User, force: bool = False) -> Enquiry:
    """Create an enquiry; 409 on an open duplicate phone unless forced."""
    if db.get(Course, payload.interested_course_id) is None:
        raise HTTPException(status_code=404, detail="Interested course not found")
    if not force:
        duplicate = enquiry_repository.find_active_duplicate(db, payload.phone_number)
        if duplicate is not None:
            raise ConflictError(
                f"An open enquiry already exists for this phone number ({duplicate.enquiry_code})",
                existing_id=duplicate.id,
            )
    enquiry = Enquiry(
        enquiry_code=next_code(db, Enquiry, Enquiry.enquiry_code, "ENQ"),
        registered_by_id=actor.id,
        **payload.model_dump(mode="json"),
    )
    # model_dump(mode="json") stringifies UUID/date; restore typed values.
    enquiry.interested_course_id = payload.interested_course_id
    enquiry.date_of_birth = payload.date_of_birth
    db.add(enquiry)
    db.flush()
    record_audit(db, actor.id, "enquiry.created", "enquiry", enquiry.id,
                 f"Enquiry {enquiry.enquiry_code} created for {enquiry.full_name}")
    db.commit()
    return enquiry_repository.get_enquiry(db, enquiry.id)


def update_enquiry(db: Session, enquiry: Enquiry, payload: EnquiryUpdate, actor: User) -> Enquiry:
    """Partially update an enquiry (including status), with audit trail."""
    changes = payload.model_dump(exclude_unset=True)
    if "interested_course_id" in changes and changes["interested_course_id"] is not None:
        if db.get(Course, changes["interested_course_id"]) is None:
            raise HTTPException(status_code=404, detail="Interested course not found")
    old_status = enquiry.status
    for field, value in changes.items():
        setattr(enquiry, field, value.value if hasattr(value, "value") else value)
    db.flush()
    if "status" in changes and enquiry.status != old_status:
        record_audit(db, actor.id, "enquiry.status_changed", "enquiry", enquiry.id,
                     f"Enquiry {enquiry.enquiry_code} status {old_status} -> {enquiry.status}")
    else:
        record_audit(db, actor.id, "enquiry.updated", "enquiry", enquiry.id,
                     f"Enquiry {enquiry.enquiry_code} updated",
                     {"fields": sorted(changes.keys())})
    db.commit()
    return enquiry_repository.get_enquiry(db, enquiry.id)


def convert_enquiry(
    db: Session,
    enquiry: Enquiry,
    overrides: ConvertEnquiryRequest | None,
    actor: User,
    force: bool = False,
) -> Learner:
    """Convert an enquiry into a learner, reusing all captured data.

    The original enquiry is retained with status `converted`. Converting
    twice is a 409; an existing learner with the same phone is a 409
    unless forced.
    """
    if enquiry.converted_learner_id is not None or enquiry.status == "converted":
        raise ConflictError("This enquiry has already been converted to a learner",
                            existing_id=enquiry.converted_learner_id)
    if not force:
        duplicate = learner_repository.find_active_duplicate(db, enquiry.phone_number)
        if duplicate is not None:
            raise ConflictError(
                f"A learner already exists for this phone number ({duplicate.learner_code})",
                existing_id=duplicate.id,
            )
    extra = overrides.model_dump(exclude_unset=True) if overrides else {}
    learner = Learner(
        learner_code=next_code(db, Learner, Learner.learner_code, "LRN"),
        full_name=enquiry.full_name,
        phone_number=enquiry.phone_number,
        email=enquiry.email,
        date_of_birth=enquiry.date_of_birth,
        address=enquiry.address,
        preferred_vehicle_type=enquiry.preferred_vehicle_type,
        has_learner_licence=enquiry.has_learner_licence,
        pickup_location=enquiry.pickup_location,
        special_requirements=enquiry.additional_requirements,
        registration_source=enquiry.source,
        status="registered",
        enquiry_id=enquiry.id,
        gender=extra.get("gender").value if extra.get("gender") else None,
        emergency_contact_name=extra.get("emergency_contact_name"),
        emergency_contact_phone=extra.get("emergency_contact_phone"),
        learner_licence_number=extra.get("learner_licence_number"),
        previous_experience=extra.get("previous_experience"),
        assigned_staff_id=extra.get("assigned_staff_id"),
    )
    if extra.get("special_requirements"):
        learner.special_requirements = extra["special_requirements"]
    db.add(learner)
    db.flush()
    enquiry.status = "converted"
    enquiry.converted_learner_id = learner.id
    record_audit(db, actor.id, "enquiry.converted", "enquiry", enquiry.id,
                 f"Enquiry {enquiry.enquiry_code} converted to learner {learner.learner_code}",
                 {"learner_id": str(learner.id)})
    record_audit(db, actor.id, "learner.created", "learner", learner.id,
                 f"Learner {learner.learner_code} created from enquiry {enquiry.enquiry_code}",
                 {"enquiry_id": str(enquiry.id)})
    db.commit()
    return learner_repository.get_learner(db, learner.id)
