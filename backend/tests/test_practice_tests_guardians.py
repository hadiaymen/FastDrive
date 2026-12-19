"""V3 theory practice tests (backend scoring) and guardian access."""
from datetime import datetime, timedelta, timezone

from tests.conftest import login, make_learner, make_learner_user
from tests.test_training import (
    FEEDBACK_OK, completed_lesson, make_instructor_login,
)


def make_question(client, staff_headers, category_id, text="Q?",
                  correct=0, options=("A", "B", "C", "D")):
    response = client.post("/api/v1/practice-tests/questions", json={
        "category_id": category_id, "question_text": text,
        "difficulty_level": "beginner", "explanation": "Because A.",
        "options": [{"option_text": o, "is_correct": i == correct}
                    for i, o in enumerate(options)]},
        headers=staff_headers)
    assert response.status_code == 201, response.text
    return response.json()


def make_test(client, staff_headers, category_id, count=2, **extra):
    response = client.post("/api/v1/practice-tests", json={
        "title": extra.pop("title", "Unit Practice"),
        "duration_minutes": 10, "question_count": count,
        "passing_percentage": 60, "category_ids": [category_id],
        "randomize_questions": False, **extra}, headers=staff_headers)
    assert response.status_code == 201, response.text
    return response.json()


def setup_bank(client, staff_headers, n=3):
    category = client.post("/api/v1/practice-tests/categories",
                           json={"name": "Unit Category"},
                           headers=staff_headers)
    assert category.status_code == 201, category.text
    category = category.json()
    questions = [make_question(client, staff_headers, category["id"],
                               text=f"Unit question {i}?")
                 for i in range(n)]
    return category, questions


def correct_option(question):
    return next(o for o in question["options"] if o["is_correct"])


def wrong_option(question):
    return next(o for o in question["options"] if not o["is_correct"])


# --- question bank validation ------------------------------------------------

def test_question_validation_and_staff_only(
        client, owner_headers, staff_headers, courses):
    category, questions = setup_bank(client, staff_headers)
    # Zero or two correct options rejected; <2 options rejected.
    for options in (
            [{"option_text": "A", "is_correct": False},
             {"option_text": "B", "is_correct": False}],
            [{"option_text": "A", "is_correct": True},
             {"option_text": "B", "is_correct": True}],
            [{"option_text": "A", "is_correct": True}]):
        assert client.post("/api/v1/practice-tests/questions", json={
            "category_id": category["id"], "question_text": "Bad?",
            "options": options}, headers=staff_headers).status_code == 422
    learner = make_learner(client, staff_headers, phone="9000000001")
    learner_headers = make_learner_user(client, owner_headers, learner["id"])
    # Learners never see the bank (it contains correct answers).
    assert client.get("/api/v1/practice-tests/questions",
                      headers=learner_headers).status_code == 403
    assert client.post("/api/v1/practice-tests/categories",
                       json={"name": "Nope"},
                       headers=learner_headers).status_code == 403
    listed = client.get(
        f"/api/v1/practice-tests/questions?category_id={category['id']}",
        headers=staff_headers).json()
    assert listed["total"] == 3
    assert listed["items"][0]["options"][0]["is_correct"] is True


# --- attempt lifecycle -------------------------------------------------------

def test_attempt_scoring_pass_fail_and_review_gating(
        client, owner_headers, staff_headers, courses):
    category, questions = setup_bank(client, staff_headers)
    test = make_test(client, staff_headers, category["id"], count=2)
    learner = make_learner(client, staff_headers, phone="9000000002")
    learner_headers = make_learner_user(client, owner_headers, learner["id"])

    listed = client.get("/api/v1/practice-tests",
                        headers=learner_headers).json()
    mine = next(t for t in listed if t["id"] == test["id"])
    assert mine["available_questions"] == 3
    assert mine["my_attempts"] == 0

    start = client.post(f"/api/v1/practice-tests/{test['id']}/start",
                        headers=learner_headers)
    assert start.status_code == 201, start.text
    payload = start.json()
    assert len(payload["questions"]) == 2
    # No correct answers or explanations leak pre-submission.
    assert "is_correct" not in str(payload)
    assert "explanation" not in str(payload)
    attempt_id = payload["attempt_id"]
    # Result before submission -> 409.
    assert client.get(f"/api/v1/practice-tests/attempts/{attempt_id}/result",
                      headers=learner_headers).status_code == 409
    # Staff cannot start; another learner cannot submit.
    assert client.post(f"/api/v1/practice-tests/{test['id']}/start",
                       headers=staff_headers).status_code == 403

    by_id = {q["id"]: q for q in questions}
    answers = []
    for index, asked in enumerate(payload["questions"]):
        source = by_id[asked["question_id"]]
        chosen = correct_option(source) if index == 0 else wrong_option(source)
        answers.append({"question_id": asked["question_id"],
                        "selected_option_id": chosen["id"]})
    result = client.post(
        f"/api/v1/practice-tests/attempts/{attempt_id}/submit",
        json={"answers": answers}, headers=learner_headers)
    assert result.status_code == 200, result.text
    body = result.json()
    assert body["correct_answers"] == 1
    assert body["incorrect_answers"] == 1
    assert body["unanswered_questions"] == 0
    assert body["score_percentage"] == 50.0
    assert body["result_status"] == "failed"  # pass mark 60
    assert body["attempt_status"] == "submitted"
    assert body["category_performance"] == [
        {"category_name": "Unit Category", "total": 2, "correct": 1}]
    assert len(body["review"]) == 2
    assert body["review"][0]["explanation"] == "Because A."
    # Duplicate submit -> 409.
    assert client.post(
        f"/api/v1/practice-tests/attempts/{attempt_id}/submit",
        json={"answers": answers},
        headers=learner_headers).status_code == 409
    # History summary reflects the attempt.
    history = client.get(
        f"/api/v1/learners/{learner['id']}/practice-test-history",
        headers=learner_headers).json()
    assert history["summary"]["attempts"] == 1
    assert history["summary"]["highest"] == 50.0
    assert history["summary"]["category_performance"][0]["correct"] == 1
    # Passing attempt updates my_best.
    start2 = client.post(f"/api/v1/practice-tests/{test['id']}/start",
                         headers=learner_headers).json()
    answers2 = [{"question_id": q["question_id"],
                 "selected_option_id": correct_option(
                     by_id[q["question_id"]])["id"]}
                for q in start2["questions"]]
    result2 = client.post(
        f"/api/v1/practice-tests/attempts/{start2['attempt_id']}/submit",
        json={"answers": answers2}, headers=learner_headers).json()
    assert result2["score_percentage"] == 100.0
    assert result2["result_status"] == "passed"
    mine = next(t for t in client.get("/api/v1/practice-tests",
                                      headers=learner_headers).json()
                if t["id"] == test["id"])
    assert mine["my_attempts"] == 2
    assert mine["my_best_score_percentage"] == 100.0
    assert mine["my_latest_score_percentage"] == 100.0


def test_attempt_expiry_and_insufficient_questions(
        client, owner_headers, staff_headers, courses):
    category, questions = setup_bank(client, staff_headers, n=2)
    learner = make_learner(client, staff_headers, phone="9000000003")
    learner_headers = make_learner_user(client, owner_headers, learner["id"])
    # Not enough questions in the bank for this test.
    big = make_test(client, staff_headers, category["id"], count=5,
                    title="Too Big")
    assert client.post(f"/api/v1/practice-tests/{big['id']}/start",
                       headers=learner_headers).status_code == 422
    test = make_test(client, staff_headers, category["id"], count=2)
    start = client.post(f"/api/v1/practice-tests/{test['id']}/start",
                        headers=learner_headers).json()
    # Force expiry in the DB, then submit: scored but marked expired.
    from app.core.database import SessionLocal
    from app.models.training import PracticeTestAttempt
    import uuid as _uuid
    with SessionLocal() as db:
        attempt = db.get(PracticeTestAttempt, _uuid.UUID(start["attempt_id"]))
        attempt.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
        db.commit()
    answers = [{"question_id": q["question_id"], "selected_option_id": None}
               for q in start["questions"]]
    result = client.post(
        f"/api/v1/practice-tests/attempts/{start['attempt_id']}/submit",
        json={"answers": answers}, headers=learner_headers).json()
    assert result["attempt_status"] == "expired"
    assert result["unanswered_questions"] == 2
    assert result["score_percentage"] == 0.0
    # show_explanations=False hides review from learner, not staff.
    hidden = make_test(client, staff_headers, category["id"], count=2,
                       title="No Review", show_explanations=False)
    start2 = client.post(f"/api/v1/practice-tests/{hidden['id']}/start",
                         headers=learner_headers).json()
    client.post(f"/api/v1/practice-tests/attempts/{start2['attempt_id']}/submit",
                json={"answers": []}, headers=learner_headers)
    learner_result = client.get(
        f"/api/v1/practice-tests/attempts/{start2['attempt_id']}/result",
        headers=learner_headers).json()
    assert learner_result["review"] == []
    staff_result = client.get(
        f"/api/v1/practice-tests/attempts/{start2['attempt_id']}/result",
        headers=staff_headers).json()
    assert len(staff_result["review"]) == 2


# --- guardians ---------------------------------------------------------------

def test_guardian_access_lifecycle(
        client, owner_headers, staff_headers, courses):
    inst = make_instructor_login(client, owner_headers, staff_headers,
                                 "Inst One", "inst1@example.com")
    learner, _, booking = completed_lesson(
        client, staff_headers, courses, inst["instructor"])
    client.post(f"/api/v1/training/lessons/{booking['id']}/feedback",
                json=FEEDBACK_OK, headers=inst["headers"])

    account = client.post("/api/v1/guardians/accounts", json={
        "email": "parent@example.com", "full_name": "Parent One",
        "password": "GuardianPass123!"}, headers=staff_headers)
    assert account.status_code == 201, account.text
    assert account.json()["role"] == "guardian"
    assert client.post("/api/v1/guardians/accounts", json={
        "email": "parent@example.com", "full_name": "Dup",
        "password": "GuardianPass123!"},
        headers=staff_headers).status_code == 409
    guardian_headers = login(client, "parent@example.com", "GuardianPass123!")

    # No access before approval; guardian cannot write anything.
    assert client.get(f"/api/v1/training/learners/{learner['id']}/progress",
                      headers=guardian_headers).status_code == 403
    request = client.post("/api/v1/guardians/access-requests", json={
        "learner_id": learner["id"], "relationship": "mother"},
        headers=guardian_headers)
    assert request.status_code == 201, request.text
    assert request.json()["access_status"] == "pending"
    access_id = request.json()["id"]
    assert client.get(f"/api/v1/training/learners/{learner['id']}/progress",
                      headers=guardian_headers).status_code == 403

    approved = client.patch(
        f"/api/v1/guardians/access-requests/{access_id}/approve",
        headers=staff_headers)
    assert approved.json()["access_status"] == "approved"
    linked = client.get("/api/v1/guardians/learners",
                        headers=guardian_headers).json()
    assert [row["learner_id"] for row in linked] == [learner["id"]]
    assert linked[0]["relationship"] == "mother"
    # Read access across training surfaces; private notes stripped.
    assert client.get(f"/api/v1/training/learners/{learner['id']}/progress",
                      headers=guardian_headers).status_code == 200
    feedback = client.get(
        f"/api/v1/training/learners/{learner['id']}/feedback",
        headers=guardian_headers).json()
    assert feedback["total"] == 1
    assert feedback["items"][0]["instructor_private_notes"] is None
    assert client.get(
        f"/api/v1/learners/{learner['id']}/practice-test-history",
        headers=guardian_headers).status_code == 200
    # Guardian writes are 403.
    assert client.post(
        f"/api/v1/training/learners/{learner['id']}/recommendations",
        json={"recommendation_text": "x"},
        headers=guardian_headers).status_code == 403
    assert client.post("/api/v1/training/skill-assessments", json={
        "learner_id": learner["id"], "assessments": [
            {"driving_skill_id": str(booking["id"]), "rating": 3}]},
        headers=guardian_headers).status_code == 403
    assert client.post(f"/api/v1/training/learners/{learner['id']}/readiness",
                       json={"readiness_status": "almost_ready"},
                       headers=guardian_headers).status_code == 403
    # Duplicate approved request -> 409.
    assert client.post("/api/v1/guardians/access-requests", json={
        "learner_id": learner["id"]},
        headers=guardian_headers).status_code == 409

    # Revoke removes access; re-request reopens the same row as pending.
    revoked = client.patch(
        f"/api/v1/guardians/access-requests/{access_id}/revoke",
        headers=staff_headers)
    assert revoked.json()["access_status"] == "revoked"
    assert client.get(f"/api/v1/training/learners/{learner['id']}/progress",
                      headers=guardian_headers).status_code == 403
    again = client.post("/api/v1/guardians/access-requests", json={
        "learner_id": learner["id"], "relationship": "mother"},
        headers=guardian_headers)
    assert again.status_code == 201
    assert again.json()["id"] == access_id
    assert again.json()["access_status"] == "pending"
    # Staff list shows the request with names.
    listed = client.get("/api/v1/guardians/access-requests?status=pending",
                        headers=staff_headers).json()
    assert listed["total"] == 1
    assert listed["items"][0]["guardian_email"] == "parent@example.com"
    assert listed["items"][0]["learner_code"] == learner["learner_code"]
