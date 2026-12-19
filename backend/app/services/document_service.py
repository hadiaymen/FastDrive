"""Document upload validation, storage and verification workflow.

Uploads are validated on extension AND declared MIME type AND magic
bytes, capped at 10 MB. Binaries go to private storage; only metadata
and the storage key are kept in PostgreSQL.
"""
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.document import LearnerDocument
from app.models.learner import Learner
from app.models.user import User
from app.schemas.document import DocumentUpdate
from app.storage import get_storage
from app.utils.audit import record_audit

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
ALLOWED_TYPES: dict[str, set[str]] = {
    ".pdf": {"application/pdf"},
    ".jpg": {"image/jpeg"},
    ".jpeg": {"image/jpeg"},
    ".png": {"image/png"},
    ".webp": {"image/webp"},
}


def _magic_matches(extension: str, data: bytes) -> bool:
    """Check file magic bytes against the claimed extension."""
    if extension == ".pdf":
        return data.startswith(b"%PDF-")
    if extension in (".jpg", ".jpeg"):
        return data.startswith(b"\xff\xd8\xff")
    if extension == ".png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if extension == ".webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False


async def read_and_validate_upload(file: UploadFile) -> tuple[bytes, str, str]:
    """Read an upload and validate type/size; returns (data, ext, mime).

    Raises 422 for unsupported extension, MIME mismatch, magic-byte
    mismatch, empty file, or size over 10 MB.
    """
    filename = file.filename or ""
    extension = Path(filename).suffix.lower()
    if extension not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=422,
            detail="Unsupported file type. Allowed: PDF, JPEG, PNG, WebP",
        )
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_TYPES[extension]:
        raise HTTPException(
            status_code=422,
            detail=f"File content type '{content_type or 'unknown'}' does not match "
                   f"extension '{extension}'",
        )
    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=422, detail="Uploaded file is empty")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=422, detail="File exceeds the 10 MB limit")
    if not _magic_matches(extension, data):
        raise HTTPException(
            status_code=422, detail="File contents do not match the claimed file type"
        )
    return data, extension, content_type


def get_document(db: Session, document_id: uuid.UUID) -> LearnerDocument | None:
    """Fetch a document with learner/uploader loaded."""
    return db.scalar(
        select(LearnerDocument)
        .options(joinedload(LearnerDocument.learner), joinedload(LearnerDocument.uploaded_by))
        .where(LearnerDocument.id == document_id)
    )


async def upload_document(
    db: Session, learner: Learner, file: UploadFile, document_type: str, actor: User
) -> LearnerDocument:
    """Validate + store a document for a learner (status `uploaded`)."""
    data, extension, content_type = await read_and_validate_upload(file)
    storage_key = f"documents/{learner.id}/{uuid.uuid4()}{extension}"
    get_storage().save(storage_key, data, content_type)
    document = LearnerDocument(
        learner_id=learner.id,
        document_type=document_type,
        original_filename=file.filename or f"document{extension}",
        content_type=content_type,
        size_bytes=len(data),
        storage_key=storage_key,
        verification_status="uploaded",
        uploaded_by_id=actor.id,
    )
    db.add(document)
    db.flush()
    record_audit(db, actor.id, "document.uploaded", "document", document.id,
                 f"Document '{document.original_filename}' ({document_type}) uploaded "
                 f"for learner {learner.learner_code}",
                 {"learner_id": str(learner.id)})
    db.commit()
    return get_document(db, document.id)


async def replace_document(
    db: Session, document: LearnerDocument, file: UploadFile, actor: User
) -> LearnerDocument:
    """Replace the stored object; verification resets to `uploaded`."""
    data, extension, content_type = await read_and_validate_upload(file)
    storage = get_storage()
    new_key = f"documents/{document.learner_id}/{uuid.uuid4()}{extension}"
    storage.save(new_key, data, content_type)
    old_key = document.storage_key
    document.storage_key = new_key
    document.original_filename = file.filename or document.original_filename
    document.content_type = content_type
    document.size_bytes = len(data)
    document.verification_status = "uploaded"
    document.review_notes = None
    document.uploaded_by_id = actor.id
    db.flush()
    record_audit(db, actor.id, "document.replaced", "document", document.id,
                 f"Document '{document.original_filename}' replaced; verification reset",
                 {"learner_id": str(document.learner_id)})
    db.commit()
    storage.delete(old_key)
    return get_document(db, document.id)


def update_document(
    db: Session, document: LearnerDocument, payload: DocumentUpdate, actor: User
) -> LearnerDocument:
    """Update verification status / review notes (verification workflow)."""
    changes = payload.model_dump(exclude_unset=True)
    old_status = document.verification_status
    if changes.get("verification_status") is not None:
        document.verification_status = changes["verification_status"].value
    if "review_notes" in changes:
        document.review_notes = changes["review_notes"]
    db.flush()
    action = (
        "document.verified" if document.verification_status == "verified"
        else "document.updated"
    )
    record_audit(db, actor.id, action, "document", document.id,
                 f"Document '{document.original_filename}' verification "
                 f"{old_status} -> {document.verification_status}",
                 {"learner_id": str(document.learner_id),
                  "review_notes": document.review_notes})
    db.commit()
    return get_document(db, document.id)


def delete_document(db: Session, document: LearnerDocument, actor: User) -> None:
    """Delete the stored object and its metadata row."""
    storage_key = document.storage_key
    record_audit(db, actor.id, "document.deleted", "document", document.id,
                 f"Document '{document.original_filename}' deleted",
                 {"learner_id": str(document.learner_id)})
    db.delete(document)
    db.commit()
    get_storage().delete(storage_key)
