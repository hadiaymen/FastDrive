"""Theory practice-test routes (V3). Literal segments register first."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_staff
from app.models.training import PracticeTestAttempt
from app.models.user import User
from app.schemas.training import (
    AttemptSubmit, PracticeTestCreate, PracticeTestUpdate, TheoryCategoryCreate,
    TheoryCategoryUpdate, TheoryQuestionCreate, TheoryQuestionUpdate,
)
from app.services import practice_test_service
from app.services.training_common import assert_can_view_learner
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["practice-tests"])


# --- categories / questions (before /{test_id}) ------------------------------

@router.get("/practice-tests/categories")
def list_categories(
    db: Session = Depends(get_db), _: User = Depends(get_current_user),
) -> list:
    """Theory categories (any authenticated role)."""
    return practice_test_service.list_categories(db)


@router.post("/practice-tests/categories", status_code=status.HTTP_201_CREATED)
def create_category(
    payload: TheoryCategoryCreate, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> dict:
    """Create a theory category (owner/staff)."""
    return practice_test_service.create_category(db, payload, actor)


@router.patch("/practice-tests/categories/{category_id}")
def update_category(
    category_id: uuid.UUID, payload: TheoryCategoryUpdate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Patch a theory category (owner/staff)."""
    return practice_test_service.update_category(db, category_id, payload, actor)


@router.get("/practice-tests/questions")
def list_questions(
    category_id: uuid.UUID | None = None, search: str | None = None,
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), _: User = Depends(require_staff),
) -> dict:
    """Question bank with correct answers (owner/staff only)."""
    rows, total = paginate(
        db, practice_test_service.questions_statement(category_id, search),
        page, page_size)
    return list_envelope(
        [practice_test_service.question_payload(q) for q in rows],
        total, page, page_size)


@router.post("/practice-tests/questions", status_code=status.HTTP_201_CREATED)
def create_question(
    payload: TheoryQuestionCreate, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> dict:
    """Create a question; exactly one correct option (owner/staff)."""
    return practice_test_service.create_question(db, payload, actor)


@router.patch("/practice-tests/questions/{question_id}")
def update_question(
    question_id: uuid.UUID, payload: TheoryQuestionUpdate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Patch a question (owner/staff)."""
    return practice_test_service.update_question(db, question_id, payload, actor)


# --- attempts (before /{test_id}) --------------------------------------------

@router.post("/practice-tests/attempts/{attempt_id}/submit")
def submit_attempt(
    attempt_id: uuid.UUID, payload: AttemptSubmit,
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Submit answers; the backend scores. Duplicate submit -> 409."""
    attempt = db.get(PracticeTestAttempt, attempt_id)
    if attempt is None:
        raise HTTPException(status_code=404, detail="Attempt not found")
    return practice_test_service.submit_attempt(db, attempt, payload, current_user)


@router.get("/practice-tests/attempts/{attempt_id}/result")
def attempt_result(
    attempt_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Scored result + gated review; in-progress -> 409."""
    attempt = db.get(PracticeTestAttempt, attempt_id)
    if attempt is None:
        raise HTTPException(status_code=404, detail="Attempt not found")
    return practice_test_service.get_attempt_result(db, attempt, current_user)


# --- tests -------------------------------------------------------------------

@router.get("/practice-tests")
def list_tests(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> list:
    """Practice tests (learner/guardian: active only) with my_* stats."""
    return practice_test_service.list_tests(db, current_user)


@router.post("/practice-tests", status_code=status.HTTP_201_CREATED)
def create_test(
    payload: PracticeTestCreate, db: Session = Depends(get_db),
    actor: User = Depends(require_staff),
) -> dict:
    """Create a practice test (owner/staff)."""
    return practice_test_service.create_test(db, payload, actor)


@router.get("/practice-tests/{test_id}")
def get_test(
    test_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """One practice test (learner/guardian: active only)."""
    test = practice_test_service.get_test_or_404(db, test_id)
    if current_user.role in ("learner", "guardian") and not test.is_active:
        raise HTTPException(status_code=404, detail="Practice test not found")
    return practice_test_service.test_payload(db, test, current_user)


@router.patch("/practice-tests/{test_id}")
def update_test(
    test_id: uuid.UUID, payload: PracticeTestUpdate,
    db: Session = Depends(get_db), actor: User = Depends(require_staff),
) -> dict:
    """Patch a practice test (owner/staff)."""
    test = practice_test_service.get_test_or_404(db, test_id)
    return practice_test_service.update_test(db, test, payload, actor)


@router.post("/practice-tests/{test_id}/start", status_code=status.HTTP_201_CREATED)
def start_test(
    test_id: uuid.UUID, db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Start an attempt (learner only); no correct answers in payload."""
    test = practice_test_service.get_test_or_404(db, test_id)
    return practice_test_service.start_attempt(db, test, current_user)


@router.get("/learners/{learner_id}/practice-test-history")
def practice_test_history(
    learner_id: uuid.UUID,
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
) -> dict:
    """Attempt history + summary (can_view_learner)."""
    learner = assert_can_view_learner(db, current_user, learner_id)
    return practice_test_service.learner_history(db, learner, page, page_size)
