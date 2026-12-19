"""Theory practice tests: question bank, attempts, backend scoring (V3).

Correct answers/explanations are never exposed before submission: the
start payload carries option ids/text only, and the review is included
only for submitted/expired attempts when the test shows explanations
(staff always). Internal practice only — not an official RTO exam.
"""
import random
import uuid
from collections import defaultdict
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import ConflictError
from app.models.learner import Learner
from app.models.training import (
    PracticeTest, PracticeTestAttempt, PracticeTestResponse, TheoryAnswerOption,
    TheoryCategory, TheoryQuestion,
)
from app.models.user import User
from app.schemas.training import (
    AttemptSubmit, PracticeTestCreate, PracticeTestUpdate, TheoryCategoryCreate,
    TheoryCategoryUpdate, TheoryQuestionCreate, TheoryQuestionUpdate,
)
from app.services.training_common import (
    can_view_learner, forbidden, is_staff, now_utc,
)
from app.services.training_service import attempt_summary
from app.utils.audit import record_audit

EXPIRY_GRACE_SECONDS = 60


# --- categories / questions --------------------------------------------------

def category_payload(category: TheoryCategory) -> dict:
    return {"id": category.id, "name": category.name,
            "description": category.description,
            "display_order": category.display_order,
            "is_active": category.is_active}


def list_categories(db: Session) -> list[dict]:
    rows = db.scalars(select(TheoryCategory)
                      .order_by(TheoryCategory.display_order, TheoryCategory.name))
    return [category_payload(c) for c in rows]


def create_category(db: Session, payload: TheoryCategoryCreate, actor: User) -> dict:
    category = TheoryCategory(**payload.model_dump())
    db.add(category)
    db.flush()
    record_audit(db, actor.id, "theory_category.created", "theory_category",
                 category.id, f"Theory category {category.name} created")
    db.commit()
    db.refresh(category)
    return category_payload(category)


def update_category(
    db: Session, category_id: uuid.UUID, payload: TheoryCategoryUpdate, actor: User,
) -> dict:
    category = db.get(TheoryCategory, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Theory category not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(category, field, value)
    db.flush()
    db.commit()
    db.refresh(category)
    return category_payload(category)


def _validate_options(options: list) -> None:
    if len(options) < 2:
        raise HTTPException(status_code=422, detail="At least 2 options are required")
    if sum(1 for o in options if o.is_correct) != 1:
        raise HTTPException(
            status_code=422, detail="Exactly one option must be correct")


def question_payload(question: TheoryQuestion) -> dict:
    """Staff view: includes is_correct + explanation."""
    return {
        "id": question.id,
        "category_id": question.category_id,
        "category_name": question.category.name if question.category else None,
        "question_text": question.question_text,
        "question_image_url": question.question_image_url,
        "difficulty_level": question.difficulty_level,
        "explanation": question.explanation,
        "is_active": question.is_active,
        "options": [{
            "id": o.id, "option_id": o.id, "option_text": o.option_text,
            "is_correct": o.is_correct, "display_order": o.display_order,
        } for o in question.options],
        "created_at": question.created_at,
        "updated_at": question.updated_at,
    }


def questions_statement(category_id: uuid.UUID | None, search: str | None):
    stmt = (select(TheoryQuestion)
            .options(selectinload(TheoryQuestion.options))
            .order_by(TheoryQuestion.created_at.desc()))
    if category_id is not None:
        stmt = stmt.where(TheoryQuestion.category_id == category_id)
    if search:
        stmt = stmt.where(TheoryQuestion.question_text.ilike(f"%{search}%"))
    return stmt


def create_question(db: Session, payload: TheoryQuestionCreate, actor: User) -> dict:
    if db.get(TheoryCategory, payload.category_id) is None:
        raise HTTPException(status_code=404, detail="Theory category not found")
    _validate_options(payload.options)
    question = TheoryQuestion(
        category_id=payload.category_id, question_text=payload.question_text,
        question_image_url=payload.question_image_url,
        difficulty_level=payload.difficulty_level.value,
        explanation=payload.explanation, is_active=payload.is_active)
    db.add(question)
    db.flush()
    for index, option in enumerate(payload.options):
        db.add(TheoryAnswerOption(
            question_id=question.id, option_text=option.option_text,
            is_correct=option.is_correct, display_order=index))
    db.flush()
    record_audit(db, actor.id, "theory_question.created", "theory_question",
                 question.id, "Theory question created")
    db.commit()
    db.refresh(question)
    return question_payload(question)


def update_question(
    db: Session, question_id: uuid.UUID, payload: TheoryQuestionUpdate, actor: User,
) -> dict:
    question = db.get(TheoryQuestion, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Theory question not found")
    changes = payload.model_dump(exclude_unset=True)
    options = changes.pop("options", None)
    if changes.get("category_id") is not None and \
            db.get(TheoryCategory, changes["category_id"]) is None:
        raise HTTPException(status_code=404, detail="Theory category not found")
    for field, value in changes.items():
        setattr(question, field, value.value if hasattr(value, "value") else value)
    if options is not None:
        parsed = payload.options or []
        _validate_options(parsed)
        for old in list(question.options):
            db.delete(old)
        db.flush()
        for index, option in enumerate(parsed):
            db.add(TheoryAnswerOption(
                question_id=question.id, option_text=option.option_text,
                is_correct=option.is_correct, display_order=index))
    db.flush()
    record_audit(db, actor.id, "theory_question.updated", "theory_question",
                 question.id, "Theory question updated",
                 {"fields": sorted(changes.keys())})
    db.commit()
    db.refresh(question)
    return question_payload(question)


# --- tests -------------------------------------------------------------------

def _available_questions(db: Session, test: PracticeTest) -> list[TheoryQuestion]:
    stmt = (select(TheoryQuestion)
            .options(selectinload(TheoryQuestion.options))
            .where(TheoryQuestion.is_active.is_(True))
            .order_by(TheoryQuestion.created_at))
    category_ids = [uuid.UUID(str(c)) for c in (test.category_ids or [])]
    if category_ids:
        stmt = stmt.where(TheoryQuestion.category_id.in_(category_ids))
    if test.difficulty_level:
        stmt = stmt.where(TheoryQuestion.difficulty_level == test.difficulty_level)
    return list(db.scalars(stmt))


def test_payload(db: Session, test: PracticeTest, viewer: User) -> dict:
    payload = {
        "id": test.id, "title": test.title, "description": test.description,
        "duration_minutes": test.duration_minutes,
        "question_count": test.question_count,
        "passing_percentage": test.passing_percentage,
        "difficulty_level": test.difficulty_level,
        "category_ids": [str(c) for c in (test.category_ids or [])],
        "randomize_questions": test.randomize_questions,
        "show_explanations": test.show_explanations,
        "is_active": test.is_active,
        "created_by": test.created_by,
        "created_at": test.created_at, "updated_at": test.updated_at,
        "available_questions": len(_available_questions(db, test)),
        "my_attempts": None, "my_best_score_percentage": None,
        "my_latest_score_percentage": None,
    }
    if viewer.role == "learner" and viewer.learner_id is not None:
        attempts = list(db.scalars(
            select(PracticeTestAttempt).where(
                PracticeTestAttempt.practice_test_id == test.id,
                PracticeTestAttempt.learner_id == viewer.learner_id,
                PracticeTestAttempt.score_percentage.is_not(None))
            .order_by(PracticeTestAttempt.submitted_at.asc())))
        payload["my_attempts"] = len(attempts)
        if attempts:
            payload["my_best_score_percentage"] = max(
                a.score_percentage for a in attempts)
            payload["my_latest_score_percentage"] = attempts[-1].score_percentage
    return payload


def list_tests(db: Session, viewer: User) -> list[dict]:
    stmt = select(PracticeTest).order_by(PracticeTest.created_at)
    if viewer.role in ("learner", "guardian"):
        stmt = stmt.where(PracticeTest.is_active.is_(True))
    return [test_payload(db, t, viewer) for t in db.scalars(stmt)]


def get_test_or_404(db: Session, test_id: uuid.UUID) -> PracticeTest:
    test = db.get(PracticeTest, test_id)
    if test is None:
        raise HTTPException(status_code=404, detail="Practice test not found")
    return test


def create_test(db: Session, payload: PracticeTestCreate, actor: User) -> dict:
    for category_id in payload.category_ids:
        if db.get(TheoryCategory, category_id) is None:
            raise HTTPException(status_code=404, detail="Theory category not found")
    test = PracticeTest(
        title=payload.title, description=payload.description,
        duration_minutes=payload.duration_minutes,
        question_count=payload.question_count,
        passing_percentage=payload.passing_percentage,
        difficulty_level=(payload.difficulty_level.value
                          if payload.difficulty_level else None),
        category_ids=[str(c) for c in payload.category_ids],
        randomize_questions=payload.randomize_questions,
        show_explanations=payload.show_explanations,
        is_active=payload.is_active, created_by=actor.id)
    db.add(test)
    db.flush()
    record_audit(db, actor.id, "practice_test.created", "practice_test",
                 test.id, f"Practice test {test.title} created")
    db.commit()
    db.refresh(test)
    return test_payload(db, test, actor)


def update_test(
    db: Session, test: PracticeTest, payload: PracticeTestUpdate, actor: User,
) -> dict:
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("category_ids") is not None:
        for category_id in changes["category_ids"]:
            if db.get(TheoryCategory, category_id) is None:
                raise HTTPException(status_code=404, detail="Theory category not found")
        changes["category_ids"] = [str(c) for c in changes["category_ids"]]
    for field, value in changes.items():
        setattr(test, field, value.value if hasattr(value, "value") else value)
    db.flush()
    record_audit(db, actor.id, "practice_test.updated", "practice_test",
                 test.id, f"Practice test {test.title} updated",
                 {"fields": sorted(changes.keys())})
    db.commit()
    db.refresh(test)
    return test_payload(db, test, actor)


# --- attempts ----------------------------------------------------------------

def start_attempt(db: Session, test: PracticeTest, actor: User) -> dict:
    """Learner-only start; response rows fix the question set."""
    if actor.role != "learner" or actor.learner_id is None:
        raise forbidden("Only a learner can start a practice test")
    if not test.is_active:
        raise HTTPException(status_code=422, detail="This practice test is inactive")
    questions = _available_questions(db, test)
    if len(questions) < test.question_count:
        raise HTTPException(
            status_code=422,
            detail=f"Only {len(questions)} questions are available; "
                   f"this test needs {test.question_count}")
    if test.randomize_questions:
        questions = random.sample(questions, test.question_count)
    else:
        questions = questions[:test.question_count]
    started = now_utc()
    attempt = PracticeTestAttempt(
        practice_test_id=test.id, learner_id=actor.learner_id,
        started_at=started,
        expires_at=started + timedelta(minutes=test.duration_minutes),
        total_questions=len(questions), attempt_status="in_progress")
    db.add(attempt)
    db.flush()
    for index, question in enumerate(questions):
        db.add(PracticeTestResponse(
            attempt_id=attempt.id, question_id=question.id, display_order=index))
    db.flush()
    db.commit()
    db.refresh(attempt)
    return {
        "attempt_id": attempt.id,
        "test": {"id": test.id, "title": test.title,
                 "duration_minutes": test.duration_minutes,
                 "passing_percentage": test.passing_percentage,
                 "question_count": test.question_count},
        "started_at": attempt.started_at,
        "expires_at": attempt.expires_at,
        "questions": [{
            "question_id": q.id,
            "question_text": q.question_text,
            "question_image_url": q.question_image_url,
            "category_name": q.category.name if q.category else None,
            "display_order": index,
            "options": [{"option_id": o.id, "option_text": o.option_text}
                        for o in q.options],
        } for index, q in enumerate(questions)],
    }


def _category_performance(attempt: PracticeTestAttempt) -> list[dict]:
    grouped: dict[str, dict] = {}
    for response in attempt.responses:
        name = (response.question.category.name
                if response.question and response.question.category else "Unknown")
        bucket = grouped.setdefault(
            name, {"category_name": name, "total": 0, "correct": 0})
        bucket["total"] += 1
        if response.is_correct:
            bucket["correct"] += 1
    return sorted(grouped.values(), key=lambda b: b["category_name"])


def result_payload(db: Session, attempt: PracticeTestAttempt, viewer: User) -> dict:
    """Scored result; review gated by submission + show_explanations."""
    test = attempt.practice_test
    payload = {
        "attempt_id": attempt.id,
        "test_id": attempt.practice_test_id,
        "test_title": test.title if test else None,
        "learner_id": attempt.learner_id,
        "started_at": attempt.started_at,
        "submitted_at": attempt.submitted_at,
        "time_taken_seconds": attempt.time_taken_seconds,
        "total_questions": attempt.total_questions,
        "correct_answers": attempt.correct_answers,
        "incorrect_answers": attempt.incorrect_answers,
        "unanswered_questions": attempt.unanswered_questions,
        "score_percentage": attempt.score_percentage,
        "passing_percentage": test.passing_percentage if test else None,
        "result_status": attempt.result_status,
        "attempt_status": attempt.attempt_status,
        "category_performance": _category_performance(attempt),
        "review": [],
    }
    show_review = attempt.attempt_status in ("submitted", "expired") and (
        is_staff(viewer) or (test is not None and test.show_explanations))
    if show_review:
        review = []
        for response in attempt.responses:
            question = response.question
            correct = next((o for o in question.options if o.is_correct), None)
            review.append({
                "question_id": question.id,
                "question_text": question.question_text,
                "category_name": question.category.name if question.category else None,
                "selected_option_id": response.selected_option_id,
                "correct_option_id": correct.id if correct else None,
                "is_correct": bool(response.is_correct),
                "explanation": question.explanation,
                "options": [{
                    "option_id": o.id, "option_text": o.option_text,
                    "is_correct": o.is_correct,
                } for o in question.options],
            })
        payload["review"] = review
    return payload


def submit_attempt(
    db: Session, attempt: PracticeTestAttempt, payload: AttemptSubmit, actor: User,
) -> dict:
    """Backend scoring; duplicate submit 409; past expiry+60s -> expired."""
    if actor.role != "learner" or actor.learner_id != attempt.learner_id:
        raise forbidden("Only the attempt's learner can submit it")
    if attempt.attempt_status != "in_progress":
        raise ConflictError("This attempt has already been submitted",
                            existing_id=attempt.id)
    answers = {a.question_id: a.selected_option_id for a in payload.answers}
    submitted = now_utc()
    correct = incorrect = unanswered = 0
    for response in attempt.responses:
        selected = answers.get(response.question_id)
        if selected is None:
            response.selected_option_id = None
            response.is_correct = None
            unanswered += 1
            continue
        option = db.get(TheoryAnswerOption, selected)
        if option is None or option.question_id != response.question_id:
            raise HTTPException(
                status_code=422,
                detail="Selected option does not belong to the question")
        response.selected_option_id = selected
        response.is_correct = bool(option.is_correct)
        response.answered_at = submitted
        if option.is_correct:
            correct += 1
        else:
            incorrect += 1
    total = attempt.total_questions or len(attempt.responses)
    attempt.correct_answers = correct
    attempt.incorrect_answers = incorrect
    attempt.unanswered_questions = unanswered
    attempt.score_percentage = round(100.0 * correct / total, 1) if total else 0.0
    attempt.result_status = (
        "passed" if attempt.score_percentage >= attempt.practice_test.passing_percentage
        else "failed")
    attempt.submitted_at = submitted
    attempt.time_taken_seconds = max(
        int((submitted - attempt.started_at).total_seconds()), 0)
    attempt.attempt_status = (
        "expired" if submitted > attempt.expires_at
        + timedelta(seconds=EXPIRY_GRACE_SECONDS) else "submitted")
    db.flush()
    record_audit(
        db, actor.id, "practice_test.submitted", "practice_test_attempt",
        attempt.id,
        f"Practice test submitted: {attempt.score_percentage}% "
        f"({attempt.result_status})",
        {"learner_id": str(attempt.learner_id),
         "attempt_status": attempt.attempt_status,
         "score_percentage": attempt.score_percentage})
    db.commit()
    db.refresh(attempt)
    return result_payload(db, attempt, actor)


def get_attempt_result(
    db: Session, attempt: PracticeTestAttempt, viewer: User,
) -> dict:
    if not (is_staff(viewer) or can_view_learner(db, viewer, attempt.learner_id)):
        raise forbidden()
    if attempt.attempt_status == "in_progress":
        raise ConflictError(
            "Attempt is still in progress; submit it to see the result",
            existing_id=attempt.id)
    return result_payload(db, attempt, viewer)


def learner_history(
    db: Session, learner: Learner, page: int, page_size: int,
) -> dict:
    """Attempt history envelope + summary with category performance."""
    stmt = (select(PracticeTestAttempt)
            .where(PracticeTestAttempt.learner_id == learner.id)
            .order_by(PracticeTestAttempt.started_at.desc()))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)))
    scored = list(db.scalars(
        select(PracticeTestAttempt).where(
            PracticeTestAttempt.learner_id == learner.id,
            PracticeTestAttempt.score_percentage.is_not(None))
        .order_by(PracticeTestAttempt.submitted_at.asc())))
    scores = [a.score_percentage for a in scored]
    grouped: dict[str, dict] = {}
    for attempt in scored:
        for bucket in _category_performance(attempt):
            agg = grouped.setdefault(
                bucket["category_name"],
                {"category_name": bucket["category_name"], "total": 0, "correct": 0})
            agg["total"] += bucket["total"]
            agg["correct"] += bucket["correct"]
    return {
        "summary": {
            "attempts": len(scored),
            "highest": max(scores) if scores else None,
            "latest": scores[-1] if scores else None,
            "average": round(sum(scores) / len(scores), 1) if scores else None,
            "category_performance": sorted(
                grouped.values(), key=lambda b: b["category_name"]),
        },
        "items": [attempt_summary(a) for a in rows],
        "total": total, "page": page, "page_size": page_size,
    }
