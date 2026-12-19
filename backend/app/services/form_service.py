"""Digital enrollment form generation and signature capture.

The generated form stores a JSON snapshot (learner, course, fees, terms
text + version) so the version a learner accepts is retained forever.
Regenerating an unsigned form replaces the snapshot and bumps `version`;
a signed form can never be regenerated (409).

Signing rule: consent must be explicit (consent=true) and a drawn PNG
signature may accompany it. After signing, enrollment moves to
`confirmed` when the required documents (government ID + address proof)
are verified, otherwise to `pending_documents`.
"""
import base64
import binascii
import re
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import TERMS_TEXT, TERMS_VERSION
from app.core.exceptions import ConflictError
from app.models.document import LearnerDocument
from app.models.enrollment import Enrollment
from app.models.signature import EnrollmentForm, SignatureRecord
from app.models.user import User
from app.schemas.enrollment import SignRequest
from app.services.enrollment_service import get_enrollment
from app.storage import get_storage
from app.utils.audit import record_audit

REQUIRED_DOCUMENT_TYPES = ("government_id", "address_proof")
MAX_SIGNATURE_BYTES = 2 * 1024 * 1024
_DATA_URL_RE = re.compile(r"^data:image/png;base64,(?P<data>[A-Za-z0-9+/=]+)$")


def get_form(db: Session, enrollment_id: uuid.UUID) -> EnrollmentForm | None:
    """Fetch the form for an enrollment, with its signature if signed."""
    return db.scalar(
        select(EnrollmentForm)
        .options(joinedload(EnrollmentForm.signature))
        .where(EnrollmentForm.enrollment_id == enrollment_id)
    )


def _build_snapshot(enrollment: Enrollment) -> dict:
    """Snapshot learner/course/fee/terms exactly as presented for signing."""
    learner, course = enrollment.learner, enrollment.course
    return {
        "learner": {
            "id": str(learner.id),
            "learner_code": learner.learner_code,
            "full_name": learner.full_name,
            "date_of_birth": learner.date_of_birth.isoformat() if learner.date_of_birth else None,
            "phone_number": learner.phone_number,
            "email": learner.email,
            "address": learner.address,
            "emergency_contact_name": learner.emergency_contact_name,
            "emergency_contact_phone": learner.emergency_contact_phone,
        },
        "course": {
            "id": str(course.id),
            "slug": course.slug,
            "name": course.name,
            "description": course.description,
            "features": course.features,
            "lessons_count": course.lessons_count,
            "lesson_duration_minutes": course.lesson_duration_minutes,
        },
        "enrollment": {
            "id": str(enrollment.id),
            "enrollment_code": enrollment.enrollment_code,
            "enrollment_date": enrollment.enrollment_date.isoformat(),
            "course_price_paise": enrollment.course_price_paise,
            "discount_paise": enrollment.discount_paise,
            "final_fee_paise": enrollment.final_fee_paise,
            "payment_status": enrollment.payment_status,
        },
        "terms_text": TERMS_TEXT,
        "terms_version": TERMS_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


def generate_form(db: Session, enrollment: Enrollment, actor: User) -> EnrollmentForm:
    """Generate (or regenerate while unsigned) the enrollment form."""
    enrollment = get_enrollment(db, enrollment.id)
    existing = get_form(db, enrollment.id)
    if existing is not None and existing.signature is not None:
        raise ConflictError(
            "This enrollment form has already been signed; the signed version is retained "
            "and cannot be regenerated"
        )
    snapshot = _build_snapshot(enrollment)
    if existing is None:
        form = EnrollmentForm(
            enrollment_id=enrollment.id, version=1, terms_version=TERMS_VERSION,
            snapshot=snapshot, generated_by_id=actor.id,
        )
        db.add(form)
    else:
        form = existing
        form.version += 1
        form.terms_version = TERMS_VERSION
        form.snapshot = snapshot
        form.generated_by_id = actor.id
    if enrollment.status == "draft":
        enrollment.status = "pending_signature"
    db.flush()
    record_audit(db, actor.id, "form.generated", "enrollment", enrollment.id,
                 f"Enrollment form v{form.version} generated for {enrollment.enrollment_code}",
                 {"form_id": str(form.id), "terms_version": TERMS_VERSION})
    db.commit()
    return get_form(db, enrollment.id)


def _decode_signature(data_url: str) -> bytes:
    """Decode/validate a PNG signature data URL."""
    match = _DATA_URL_RE.match(data_url.strip())
    if not match:
        raise HTTPException(status_code=422, detail="Signature must be a PNG data URL")
    try:
        data = base64.b64decode(match.group("data"), validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=422, detail="Signature image is not valid base64") from None
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise HTTPException(status_code=422, detail="Signature image must be a PNG")
    if len(data) > MAX_SIGNATURE_BYTES:
        raise HTTPException(status_code=422, detail="Signature image is too large")
    return data


def sign_enrollment(
    db: Session, enrollment: Enrollment, payload: SignRequest, actor: User
) -> SignatureRecord:
    """Record explicit consent (+ optional drawn signature) exactly once."""
    if not payload.consent:
        raise HTTPException(
            status_code=422, detail="Explicit consent is required to sign the enrollment form"
        )
    form = get_form(db, enrollment.id)
    if form is None:
        raise ConflictError("Generate the enrollment form before signing")
    if form.signature is not None:
        raise ConflictError("This enrollment form has already been signed")
    storage_key: str | None = None
    if payload.signature_data_url:
        image = _decode_signature(payload.signature_data_url)
        storage_key = f"signatures/{enrollment.id}/{uuid.uuid4()}.png"
        get_storage().save(storage_key, image, "image/png")
    signature = SignatureRecord(
        enrollment_id=enrollment.id,
        form_id=form.id,
        learner_id=enrollment.learner_id,
        signer_name=payload.signer_name.strip(),
        consent=True,
        document_version=form.terms_version,
        signing_user_id=actor.id,
        storage_key=storage_key,
    )
    db.add(signature)
    enrollment.terms_accepted = True
    # Confirmed only when required documents are already verified.
    verified_types = set(
        db.scalars(
            select(LearnerDocument.document_type).where(
                LearnerDocument.learner_id == enrollment.learner_id,
                LearnerDocument.verification_status == "verified",
            )
        )
    )
    if enrollment.status != "cancelled":
        enrollment.status = (
            "confirmed"
            if all(doc_type in verified_types for doc_type in REQUIRED_DOCUMENT_TYPES)
            else "pending_documents"
        )
    db.flush()
    record_audit(db, actor.id, "form.signed", "enrollment", enrollment.id,
                 f"Enrollment {enrollment.enrollment_code} signed by {signature.signer_name} "
                 f"(terms v{form.terms_version}); status -> {enrollment.status}",
                 {"signature_id": str(signature.id), "form_id": str(form.id)})
    db.commit()
    db.refresh(signature)
    return signature
