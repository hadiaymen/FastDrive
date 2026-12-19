"""Trial-lesson logic, including enquiry status propagation.

Propagation rules (build contract):
- Creating a trial linked to an enquiry moves a `new`/`contacted` enquiry
  to `trial_requested`, or to `trial_scheduled` when the trial is created
  already `scheduled`.
- Marking a linked trial `completed` sets the enquiry to
  `trial_completed` (unless already converted); `scheduled` likewise
  moves an open enquiry to `trial_scheduled`.
"""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.enquiry import Enquiry
from app.models.learner import Learner
from app.models.trial_lesson import TrialLesson
from app.models.user import User
from app.schemas.trial import TrialCreate, TrialUpdate
from app.utils.audit import record_audit
from app.utils.codes import next_code


def _propagate_to_enquiry(db: Session, trial: TrialLesson, actor: User) -> None:
    """Reflect trial status onto the linked enquiry (see module docstring)."""
    if trial.enquiry_id is None:
        return
    enquiry = db.get(Enquiry, trial.enquiry_id)
    if enquiry is None or enquiry.status == "converted":
        return
    new_status: str | None = None
    if trial.status == "completed":
        new_status = "trial_completed"
    elif trial.status == "scheduled" and enquiry.status in (
        "new", "contacted", "trial_requested",
    ):
        new_status = "trial_scheduled"
    elif trial.status == "requested" and enquiry.status in ("new", "contacted"):
        new_status = "trial_requested"
    if new_status and enquiry.status != new_status:
        old_status = enquiry.status
        enquiry.status = new_status
        record_audit(db, actor.id, "enquiry.status_changed", "enquiry", enquiry.id,
                     f"Enquiry {enquiry.enquiry_code} status {old_status} -> {new_status} "
                     f"(trial {trial.trial_code})")


def _validate_links(db: Session, enquiry_id, learner_id) -> None:
    if enquiry_id is not None and db.get(Enquiry, enquiry_id) is None:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    if learner_id is not None and db.get(Learner, learner_id) is None:
        raise HTTPException(status_code=404, detail="Learner not found")


def create_trial(db: Session, payload: TrialCreate, actor: User) -> TrialLesson:
    """Create a trial lesson request and propagate status to its enquiry."""
    _validate_links(db, payload.enquiry_id, payload.learner_id)
    data = payload.model_dump()
    data["vehicle_type"] = data["vehicle_type"].value
    data["status"] = data["status"].value
    trial = TrialLesson(
        trial_code=next_code(db, TrialLesson, TrialLesson.trial_code, "TRL"), **data
    )
    db.add(trial)
    db.flush()
    record_audit(db, actor.id, "trial.created", "trial", trial.id,
                 f"Trial {trial.trial_code} created for {trial.prospect_name}")
    _propagate_to_enquiry(db, trial, actor)
    db.commit()
    db.refresh(trial)
    return trial


def update_trial(db: Session, trial: TrialLesson, payload: TrialUpdate, actor: User) -> TrialLesson:
    """Update a trial (status/feedback/interest) and propagate to enquiry."""
    changes = payload.model_dump(exclude_unset=True)
    _validate_links(db, changes.get("enquiry_id"), changes.get("learner_id"))
    old_status = trial.status
    for field, value in changes.items():
        setattr(trial, field, value.value if hasattr(value, "value") else value)
    db.flush()
    if "status" in changes and trial.status != old_status:
        record_audit(db, actor.id, "trial.status_changed", "trial", trial.id,
                     f"Trial {trial.trial_code} status {old_status} -> {trial.status}",
                     {"feedback": trial.feedback, "learner_interest": trial.learner_interest})
        _propagate_to_enquiry(db, trial, actor)
    else:
        record_audit(db, actor.id, "trial.updated", "trial", trial.id,
                     f"Trial {trial.trial_code} updated", {"fields": sorted(changes.keys())})
    db.commit()
    db.refresh(trial)
    return trial
