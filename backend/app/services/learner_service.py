"""Learner business logic: create/update with duplicate guard."""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError
from app.models.learner import Learner
from app.models.user import User
from app.repositories import learner_repository
from app.schemas.learner import LearnerCreate, LearnerUpdate
from app.utils.audit import record_audit
from app.utils.codes import next_code


def create_learner(db: Session, payload: LearnerCreate, actor: User, force: bool = False) -> Learner:
    """Create a learner profile; 409 on duplicate phone unless forced."""
    if payload.assigned_staff_id is not None and db.get(User, payload.assigned_staff_id) is None:
        raise HTTPException(status_code=404, detail="Assigned staff member not found")
    if not force:
        duplicate = learner_repository.find_active_duplicate(db, payload.phone_number)
        if duplicate is not None:
            raise ConflictError(
                f"A learner already exists for this phone number ({duplicate.learner_code})",
                existing_id=duplicate.id,
            )
    data = payload.model_dump()
    for field in ("gender", "preferred_vehicle_type", "status"):
        if data.get(field) is not None:
            data[field] = data[field].value
    learner = Learner(
        learner_code=next_code(db, Learner, Learner.learner_code, "LRN"), **data
    )
    db.add(learner)
    db.flush()
    record_audit(db, actor.id, "learner.created", "learner", learner.id,
                 f"Learner {learner.learner_code} created ({learner.full_name})")
    db.commit()
    return learner_repository.get_learner(db, learner.id)


def update_learner(db: Session, learner: Learner, payload: LearnerUpdate, actor: User) -> Learner:
    """Partially update a learner profile, with audit trail."""
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("assigned_staff_id") is not None:
        if db.get(User, changes["assigned_staff_id"]) is None:
            raise HTTPException(status_code=404, detail="Assigned staff member not found")
    old_status = learner.status
    for field, value in changes.items():
        setattr(learner, field, value.value if hasattr(value, "value") else value)
    db.flush()
    if "status" in changes and learner.status != old_status:
        record_audit(db, actor.id, "learner.status_changed", "learner", learner.id,
                     f"Learner {learner.learner_code} status {old_status} -> {learner.status}")
    else:
        record_audit(db, actor.id, "learner.updated", "learner", learner.id,
                     f"Learner {learner.learner_code} updated",
                     {"fields": sorted(changes.keys())})
    db.commit()
    return learner_repository.get_learner(db, learner.id)
