"""Document routes: private upload/download with authorization checks."""
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_staff
from app.models.document import LearnerDocument
from app.models.learner import Learner
from app.models.user import User
from app.schemas.common import Page
from app.schemas.document import DocumentOut, DocumentUpdate
from app.services import document_service
from app.storage import get_storage
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["documents"])


def _authorize_learner_access(current_user: User, learner_id: uuid.UUID) -> None:
    """Staff may access any learner; learners only their own record."""
    if current_user.role in ("owner", "office_staff"):
        return
    if current_user.role == "learner" and current_user.learner_id == learner_id:
        return
    raise HTTPException(
        status_code=403, detail="You do not have permission to access these documents"
    )


@router.post(
    "/learners/{learner_id}/documents",
    response_model=DocumentOut,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    learner_id: uuid.UUID,
    file: UploadFile = File(...),
    document_type: str = Form(...),
    db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
):
    """Upload a document for a learner (multipart: file + document_type)."""
    if document_type not in ("government_id", "address_proof", "photograph", "other"):
        raise HTTPException(status_code=422, detail="Invalid document_type")
    learner = db.get(Learner, learner_id)
    if learner is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    return await document_service.upload_document(db, learner, file, document_type, actor)


@router.get("/learners/{learner_id}/documents", response_model=Page[DocumentOut])
def list_learner_documents(
    learner_id: uuid.UUID,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Documents for one learner (staff or the learner themself)."""
    _authorize_learner_access(current_user, learner_id)
    if db.get(Learner, learner_id) is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    statement = (
        select(LearnerDocument)
        .options(joinedload(LearnerDocument.learner), joinedload(LearnerDocument.uploaded_by))
        .where(LearnerDocument.learner_id == learner_id)
        .order_by(LearnerDocument.created_at.desc())
    )
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope(rows, total, page, page_size)


@router.get("/documents", response_model=Page[DocumentOut])
def list_documents(
    verification_status: str | None = None,
    document_type: str | None = None,
    search: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_staff),
) -> dict:
    """All documents for the Documents page (staff only)."""
    statement = (
        select(LearnerDocument)
        .options(joinedload(LearnerDocument.learner), joinedload(LearnerDocument.uploaded_by))
        .order_by(LearnerDocument.created_at.desc())
    )
    if verification_status:
        statement = statement.where(LearnerDocument.verification_status == verification_status)
    if document_type:
        statement = statement.where(LearnerDocument.document_type == document_type)
    if search:
        pattern = f"%{search}%"
        statement = statement.join(Learner, Learner.id == LearnerDocument.learner_id).where(
            or_(Learner.full_name.ilike(pattern),
                LearnerDocument.original_filename.ilike(pattern))
        )
    rows, total = paginate(db, statement, page, page_size)
    return list_envelope(rows, total, page, page_size)


@router.get("/documents/{document_id}/download")
def download_document(
    document_id: uuid.UUID,
    disposition: str = Query("attachment", pattern="^(inline|attachment)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Authorized download: S3 presigned redirect (307) or local stream."""
    document = document_service.get_document(db, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    _authorize_learner_access(current_user, document.learner_id)
    storage = get_storage()
    presigned = storage.presigned_url(
        document.storage_key, document.original_filename, disposition
    )
    if presigned:
        return RedirectResponse(url=presigned, status_code=307)
    path = storage.local_path(document.storage_key)
    if path is None:
        raise HTTPException(status_code=404, detail="Document file not found in storage")
    return FileResponse(
        path,
        media_type=document.content_type,
        filename=document.original_filename,
        content_disposition_type=disposition,
    )


@router.patch("/documents/{document_id}", response_model=DocumentOut)
def update_document(
    document_id: uuid.UUID,
    payload: DocumentUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
):
    """Update verification status / review notes (staff only)."""
    document = document_service.get_document(db, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    return document_service.update_document(db, document, payload, actor)


@router.post("/documents/{document_id}/replace", response_model=DocumentOut)
async def replace_document(
    document_id: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
):
    """Replace a document file; verification resets to uploaded."""
    document = document_service.get_document(db, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    return await document_service.replace_document(db, document, file, actor)


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: uuid.UUID, db: Session = Depends(get_db), actor: User = Depends(require_staff)
) -> None:
    """Delete a document and its stored object (staff only)."""
    document = document_service.get_document(db, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    document_service.delete_document(db, document, actor)
