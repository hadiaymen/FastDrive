"""V3 training: lesson history, feedback, skills, progress, readiness."""
import uuid
from tests.conftest import login, make_learner_user
from tests.test_scheduling import (
    book, future_slot, make_confirmed_learner, make_instructor, make_vehicle,
)

FEEDBACK_OK = {
    "lesson_objective": "Junction work",
    "skills_practised": ["Mirror usage"],
    "strengths": "Good observation",
    "improvement_areas": "Earlier signalling",
    "instructor_comments": "Solid progress",
    "instructor_private_notes": "Nervous at roundabouts",
    "next_steps": "More junction practice",
    "lesson_outcome": "good",
    "recommendation": "continue_planned",
    "report_status": "submitted",
}


def make_instructor_login(client, owner_headers, staff_headers, name, email):
    """Instructor-role user linked to an Instructor row; returns dict."""
    user = client.post("/api/v1/users", json={
        "email": email, "password": "InstructorPass123!",
        "full_name": name, "role": "instructor"}, headers=owner_headers)
    assert user.status_code == 201, user.text
    instructor = make_instructor(
        client, staff_headers, name=name, user_id=user.json()["id"])
    return {"instructor": instructor,
            "headers": login(client, email, "InstructorPass123!")}


def completed_lesson(client, staff_headers, courses, instructor, days=7,
                     hour=10, slug="car-learner", name="Asha Kumar"):
    """Learner + confirmed enrollment + completed booking."""
    learner, enrollment = make_confirmed_learner(
        client, staff_headers, courses, slug=slug, name=name)
    vehicle = make_vehicle(client, staff_headers)
    booking = book(client, staff_headers, learner, instructor, vehicle,
                   future_slot(days=days, hour=hour))
    assert booking.status_code == 201, booking.text
    booking = booking.json()
    done = client.post(f"/api/v1/bookings/{booking['id']}/complete",
                       json={}, headers=staff_headers)
    assert done.status_code == 200, done.text
    return learner, enrollment, booking


def car_skill(client, headers, name):
    categories = client.get(
        "/api/v1/training/skills/categories?vehicle_type=car",
        headers=headers).json()
    for category in categories:
        for skill in category["skills"]:
            if skill["name"] == name:
                return skill
    raise AssertionError(f"skill {name} not seeded")


# --- lesson history ----------------------------------------------------------

def test_lesson_history_filters_and_summary(
        client, owner_headers, staff_headers, courses):
    inst = make_instructor_login(client, owner_headers, staff_headers,
                                 "Inst One", "inst1@example.com")
    learner, _, booking = completed_lesson(
        client, staff_headers, courses, inst["instructor"])
    # A second, still-scheduled lesson for the same learner.
    vehicle = make_vehicle(client, staff_headers)
    scheduled = book(client, staff_headers, learner, inst["instructor"],
                     vehicle, future_slot(days=9, hour=10))
    assert scheduled.status_code == 201, scheduled.text

    history = client.get(
        f"/api/v1/training/learners/{learner['id']}/lesson-history",
        headers=staff_headers)
    assert history.status_code == 200, history.text
    body = history.json()
    assert body["total"] == 2
    assert body["summary"] == {
        "total_completed": 1,
        "latest_completed_at": body["summary"]["latest_completed_at"],
        "reports_submitted": 0, "reports_pending": 1}
    assert body["summary"]["latest_completed_at"] is not None
    by_status = {i["booking_status"]: i for i in body["items"]}
    assert by_status["completed"]["report_status"] == "pending"
    assert by_status["scheduled"]["report_status"] is None

    only_completed = client.get(
        f"/api/v1/training/learners/{learner['id']}/lesson-history"
        "?completed_only=true", headers=staff_headers).json()
    assert only_completed["total"] == 1
    filtered = client.get(
        f"/api/v1/training/learners/{learner['id']}/lesson-history"
        f"?status=completed&instructor_id={inst['instructor']['id']}",
        headers=staff_headers).json()
    assert filtered["total"] == 1
    wrong_instructor = client.get(
        f"/api/v1/training/learners/{learner['id']}/lesson-history"
        f"?instructor_id={uuid.uuid4()}", headers=staff_headers).json()
    assert wrong_instructor["total"] == 0
    # Instructor assigned can view; date filter excludes everything.
    assert client.get(
        f"/api/v1/training/learners/{learner['id']}/lesson-history",
        headers=inst["headers"]).status_code == 200
    from urllib.parse import quote
    future = quote(future_slot(days=30).isoformat())
    assert client.get(
        f"/api/v1/training/learners/{learner['id']}/lesson-history"
        f"?date_from={future}", headers=staff_headers).json()["total"] == 0


# --- feedback ----------------------------------------------------------------

def test_feedback_lifecycle_and_permissions(
        client, owner_headers, staff_headers, courses):
    inst = make_instructor_login(client, owner_headers, staff_headers,
                                 "Inst One", "inst1@example.com")
    other = make_instructor_login(client, owner_headers, staff_headers,
                                  "Inst Two", "inst2@example.com")
    learner, _, booking = completed_lesson(
        client, staff_headers, courses, inst["instructor"])
    learner_headers = make_learner_user(client, owner_headers, learner["id"])
    url = f"/api/v1/training/lessons/{booking['id']}/feedback"

    # Other instructor and learner cannot write.
    assert client.post(url, json=FEEDBACK_OK,
                       headers=other["headers"]).status_code == 403
    assert client.post(url, json=FEEDBACK_OK,
                       headers=learner_headers).status_code == 403
    # Submitted requires the core fields.
    incomplete = {**FEEDBACK_OK, "strengths": ""}
    assert client.post(url, json=incomplete,
                       headers=inst["headers"]).status_code == 422
    # Draft first, then submit via PATCH.
    draft = client.post(url, json={"report_status": "draft",
                                   "strengths": "Good start"},
                        headers=inst["headers"])
    assert draft.status_code == 201, draft.text
    feedback_id = draft.json()["id"]
    assert draft.json()["submitted_at"] is None
    # Duplicate create -> 409 with existing_id.
    dup = client.post(url, json=FEEDBACK_OK, headers=inst["headers"])
    assert dup.status_code == 409
    assert dup.json()["existing_id"] == feedback_id
    # Learner cannot see the draft.
    assert client.get(url, headers=learner_headers).status_code == 404
    submitted = client.patch(
        f"/api/v1/training/feedback/{feedback_id}", json=FEEDBACK_OK,
        headers=inst["headers"])
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["report_status"] == "submitted"
    assert submitted.json()["submitted_at"] is not None
    # Private notes hidden from learner, visible to instructor/staff.
    learner_view = client.get(url, headers=learner_headers)
    assert learner_view.status_code == 200
    assert learner_view.json()["instructor_private_notes"] is None
    assert client.get(url, headers=inst["headers"]).json()[
        "instructor_private_notes"] == "Nervous at roundabouts"
    # Submitted -> draft forbidden; correction marks is_corrected.
    assert client.patch(f"/api/v1/training/feedback/{feedback_id}",
                        json={"report_status": "draft"},
                        headers=inst["headers"]).status_code == 422
    corrected = client.patch(
        f"/api/v1/training/feedback/{feedback_id}",
        json={"strengths": "Excellent observation"}, headers=inst["headers"])
    assert corrected.status_code == 200
    assert corrected.json()["is_corrected"] is True
    assert corrected.json()["revision_count"] == 1
    history = client.get(
        f"/api/v1/training/learners/{learner['id']}/lesson-history",
        headers=staff_headers).json()
    assert history["items"][0]["report_status"] == "corrected"
    assert history["summary"]["reports_submitted"] == 1
    assert history["summary"]["reports_pending"] == 0
    # Other instructor cannot edit someone else's report.
    assert client.patch(f"/api/v1/training/feedback/{feedback_id}",
                        json={"strengths": "x"},
                        headers=other["headers"]).status_code == 403
    # Lesson detail bundles feedback.
    detail = client.get(f"/api/v1/training/lessons/{booking['id']}",
                        headers=learner_headers).json()
    assert detail["feedback"]["id"] == feedback_id
    assert detail["feedback"]["instructor_private_notes"] is None


def test_feedback_requires_completed_booking(
        client, owner_headers, staff_headers, courses):
    inst = make_instructor_login(client, owner_headers, staff_headers,
                                 "Inst One", "inst1@example.com")
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    vehicle = make_vehicle(client, staff_headers)
    booking = book(client, staff_headers, learner, inst["instructor"],
                   vehicle, future_slot(days=7)).json()
    response = client.post(
        f"/api/v1/training/lessons/{booking['id']}/feedback",
        json=FEEDBACK_OK, headers=inst["headers"])
    assert response.status_code == 422
    # Pending list is empty until completion, then shows the lesson.
    pending = client.get("/api/v1/training/feedback/pending",
                         headers=inst["headers"]).json()
    assert pending["total"] == 0
    client.post(f"/api/v1/bookings/{booking['id']}/complete",
                json={}, headers=staff_headers)
    pending = client.get("/api/v1/training/feedback/pending",
                         headers=inst["headers"]).json()
    assert pending["total"] == 1
    assert pending["items"][0]["booking_id"] == booking["id"]
    # Staff can submit on behalf; recorded instructor is the booking's.
    created = client.post(
        f"/api/v1/training/lessons/{booking['id']}/feedback",
        json=FEEDBACK_OK, headers=staff_headers)
    assert created.status_code == 201, created.text
    assert created.json()["instructor_id"] == inst["instructor"]["id"]
    assert client.get("/api/v1/training/feedback/pending",
                      headers=staff_headers).json()["total"] == 0


# --- skills ------------------------------------------------------------------

def test_skill_template_crud_permissions(
        client, owner_headers, staff_headers, courses):
    inst = make_instructor_login(client, owner_headers, staff_headers,
                                 "Inst One", "inst1@example.com")
    categories = client.get("/api/v1/training/skills/categories",
                            headers=inst["headers"])
    assert categories.status_code == 200
    car = [c for c in categories.json() if c["vehicle_type"] == "car"]
    two = [c for c in categories.json() if c["vehicle_type"] == "two_wheeler"]
    assert len(car) == 6 and len(two) == 6
    assert sum(len(c["skills"]) for c in car) >= 30
    # Instructor cannot edit the template.
    assert client.post("/api/v1/training/skills/categories",
                       json={"name": "Nope"},
                       headers=inst["headers"]).status_code == 403
    created = client.post("/api/v1/training/skills/categories", json={
        "name": "Test Category", "vehicle_type": "car", "display_order": 99},
        headers=staff_headers)
    assert created.status_code == 201, created.text
    category_id = created.json()["id"]
    skill = client.post(
        f"/api/v1/training/skills/categories/{category_id}/skills",
        json={"name": "Test Skill", "is_essential": True},
        headers=staff_headers)
    assert skill.status_code == 201
    patched = client.patch(f"/api/v1/training/skills/{skill.json()['id']}",
                           json={"is_active": False}, headers=staff_headers)
    assert patched.json()["is_active"] is False
    assert client.patch(f"/api/v1/training/skills/categories/{category_id}",
                        json={"is_active": False},
                        headers=inst["headers"]).status_code == 403


def test_skill_assessments_current_state_and_history(
        client, owner_headers, staff_headers, courses):
    inst = make_instructor_login(client, owner_headers, staff_headers,
                                 "Inst One", "inst1@example.com")
    learner, _, booking = completed_lesson(
        client, staff_headers, courses, inst["instructor"])
    mirror = car_skill(client, staff_headers, "Mirror usage")
    brake = car_skill(client, staff_headers, "Brake control")
    url = "/api/v1/training/skill-assessments"
    # Rating validation: 0 and 6 rejected.
    for bad in (0, 6):
        assert client.post(url, json={
            "learner_id": learner["id"],
            "assessments": [{"driving_skill_id": mirror["id"], "rating": bad}]},
            headers=inst["headers"]).status_code == 422
    created = client.post(url, json={
        "learner_id": learner["id"], "booking_id": booking["id"],
        "assessments": [
            {"driving_skill_id": mirror["id"], "rating": 2,
             "observation": "Forgets mirrors"},
            {"driving_skill_id": brake["id"], "rating": None}]},
        headers=inst["headers"])
    assert created.status_code == 201, created.text
    assert len(created.json()) == 2
    # Second assessment improves mirror; history preserved.
    client.post(url, json={
        "learner_id": learner["id"],
        "assessments": [{"driving_skill_id": mirror["id"], "rating": 4}]},
        headers=inst["headers"])
    skills = client.get(f"/api/v1/training/learners/{learner['id']}/skills",
                        headers=staff_headers).json()
    flat = {s["name"]: s for c in skills["categories"] for s in c["skills"]}
    assert flat["Mirror usage"]["current_rating"] == 4
    assert flat["Mirror usage"]["previous_rating"] == 2
    assert flat["Mirror usage"]["trend"] == "improved"
    assert flat["Mirror usage"]["assessment_count"] == 2
    assert flat["Brake control"]["current_rating"] is None
    assert flat["Brake control"]["trend"] == "not_assessed"
    assert skills["summary"]["assessed_skills"] == 1
    assert skills["summary"]["competent_skills"] == 1
    history = client.get(
        f"/api/v1/training/learners/{learner['id']}/skill-history"
        f"?skill_id={mirror['id']}", headers=staff_headers).json()
    assert history["total"] == 2
    assert history["items"][0]["rating"] == 4  # newest first
    # Explicit Not Assessed resets current state.
    client.post(url, json={
        "learner_id": learner["id"],
        "assessments": [{"driving_skill_id": mirror["id"], "rating": None}]},
        headers=inst["headers"])
    skills = client.get(f"/api/v1/training/learners/{learner['id']}/skills",
                        headers=staff_headers).json()
    flat = {s["name"]: s for c in skills["categories"] for s in c["skills"]}
    assert flat["Mirror usage"]["current_rating"] is None
    assert flat["Mirror usage"]["trend"] == "not_assessed"
    # Staff must name the instructor; unassigned instructor is 403.
    assert client.post(url, json={
        "learner_id": learner["id"],
        "assessments": [{"driving_skill_id": mirror["id"], "rating": 3}]},
        headers=staff_headers).status_code == 422
    other = make_instructor_login(client, owner_headers, staff_headers,
                                  "Inst Two", "inst2@example.com")
    assert client.post(url, json={
        "learner_id": learner["id"],
        "assessments": [{"driving_skill_id": mirror["id"], "rating": 3}]},
        headers=other["headers"]).status_code == 403
    # Booking of another learner rejected.
    learner2, _, booking2 = completed_lesson(
        client, staff_headers, courses, inst["instructor"], days=8,
        name="Bala Kumar")
    assert client.post(url, json={
        "learner_id": learner["id"], "booking_id": booking2["id"],
        "assessments": [{"driving_skill_id": mirror["id"], "rating": 3}]},
        headers=inst["headers"]).status_code == 422


# --- progress + recommendations ----------------------------------------------

def test_progress_calculation_and_recommendations(
        client, owner_headers, staff_headers, courses):
    inst = make_instructor_login(client, owner_headers, staff_headers,
                                 "Inst One", "inst1@example.com")
    learner, _, booking = completed_lesson(
        client, staff_headers, courses, inst["instructor"])
    # One cancelled lesson must not count as completed.
    vehicle = make_vehicle(client, staff_headers)
    extra = book(client, staff_headers, learner, inst["instructor"],
                 vehicle, future_slot(days=9)).json()
    client.post(f"/api/v1/bookings/{extra['id']}/cancel",
                json={"reason": "sick"}, headers=staff_headers)
    mirror = car_skill(client, staff_headers, "Mirror usage")
    client.post("/api/v1/training/skill-assessments", json={
        "learner_id": learner["id"],
        "assessments": [{"driving_skill_id": mirror["id"], "rating": 5}]},
        headers=inst["headers"])
    progress = client.get(f"/api/v1/training/learners/{learner['id']}/progress",
                          headers=staff_headers)
    assert progress.status_code == 200, progress.text
    body = progress.json()
    assert "overall" not in str(body).lower()
    assert body["enrollment"]["completed_lessons"] == 1
    assert body["enrollment"]["total_lessons"] == 20
    assert body["enrollment"]["lesson_completion_percentage"] == 5.0
    assert body["enrollment"]["cancelled_lessons"] == 1
    assert body["skills"]["assessed"] == 1
    assert body["skills"]["average_current_rating"] == 5.0
    assert body["skills"]["skill_progress_percentage"] == round(
        100.0 / body["skills"]["applicable"], 1)
    assert body["theory"]["attempts"] == 0
    assert body["theory"]["highest_score_percentage"] is None
    assert body["readiness"] == {"status": "not_evaluated"}
    assert body["charts"]["skill_trend"][0]["average_rating"] == 5.0
    assert sum(m["completed"] for m in body["charts"]["lesson_activity"]) == 1

    # Recommendations CRUD + review.
    created = client.post(
        f"/api/v1/training/learners/{learner['id']}/recommendations",
        json={"recommendation_text": "Practise mirrors daily",
              "priority": "high", "driving_skill_id": mirror["id"]},
        headers=inst["headers"])
    assert created.status_code == 201, created.text
    rec_id = created.json()["id"]
    assert created.json()["review_status"] == "pending"
    listed = client.get(
        f"/api/v1/training/learners/{learner['id']}/recommendations"
        "?review_status=pending", headers=staff_headers).json()
    assert [r["id"] for r in listed] == [rec_id]
    reviewed = client.patch(f"/api/v1/training/recommendations/{rec_id}",
                            json={"review_status": "reviewed"},
                            headers=inst["headers"])
    assert reviewed.json()["review_status"] == "reviewed"
    assert reviewed.json()["reviewed_at"] is not None
    learner_headers = make_learner_user(client, owner_headers, learner["id"])
    assert client.post(
        f"/api/v1/training/learners/{learner['id']}/recommendations",
        json={"recommendation_text": "x"},
        headers=learner_headers).status_code == 403


# --- readiness ---------------------------------------------------------------

def test_readiness_flow_and_permissions(
        client, owner_headers, staff_headers, courses):
    inst = make_instructor_login(client, owner_headers, staff_headers,
                                 "Inst One", "inst1@example.com")
    other = make_instructor_login(client, owner_headers, staff_headers,
                                  "Inst Two", "inst2@example.com")
    learner, _, _ = completed_lesson(
        client, staff_headers, courses, inst["instructor"])
    url = f"/api/v1/training/learners/{learner['id']}/readiness"
    overview = client.get(url, headers=staff_headers).json()
    assert overview["current"] is None
    assert overview["criteria"]["lessons_completed"] == 1
    assert overview["criteria"]["essential_skills_total"] > 0
    # Awaiting readiness until a later-stage assessment exists.
    pending = client.get("/api/v1/training/readiness/pending",
                         headers=staff_headers).json()
    assert learner["id"] in [r["learner_id"] for r in pending]
    # Unrelated instructor cannot assess; learner cannot write.
    assert client.post(url, json={"readiness_status": "almost_ready"},
                       headers=other["headers"]).status_code == 403
    # recommended_for_test needs safety observations.
    assert client.post(url, json={
        "readiness_status": "recommended_for_test"},
        headers=inst["headers"]).status_code == 422
    created = client.post(url, json={
        "readiness_status": "needs_more_practice",
        "safety_observations": "Late braking at junctions",
        "instructor_remarks": "Two more weeks"},
        headers=inst["headers"])
    assert created.status_code == 201, created.text
    overview = client.get(url, headers=staff_headers).json()
    assert overview["current"]["readiness_status"] == "needs_more_practice"
    assert len(overview["history"]) == 1
    recommended = client.post(url, json={
        "readiness_status": "recommended_for_test",
        "safety_observations": "Consistently safe and observant"},
        headers=inst["headers"])
    assert recommended.status_code == 201
    overview = client.get(url, headers=staff_headers).json()
    assert len(overview["history"]) == 2  # history preserved
    pending = client.get("/api/v1/training/readiness/pending",
                         headers=staff_headers).json()
    assert learner["id"] not in [r["learner_id"] for r in pending]
    detail = client.get(
        f"/api/v1/training/readiness/{recommended.json()['id']}",
        headers=inst["headers"])
    assert detail.status_code == 200


# --- dashboards + cross-access -----------------------------------------------

def test_dashboards_and_cross_access(
        client, owner_headers, staff_headers, courses):
    inst = make_instructor_login(client, owner_headers, staff_headers,
                                 "Inst One", "inst1@example.com")
    other = make_instructor_login(client, owner_headers, staff_headers,
                                  "Inst Two", "inst2@example.com")
    learner, _, booking = completed_lesson(
        client, staff_headers, courses, inst["instructor"])
    learner2, _ = make_confirmed_learner(
        client, staff_headers, courses, name="Bala Kumar")
    learner_headers = make_learner_user(client, owner_headers, learner["id"])

    dashboard = client.get("/api/v1/training/dashboard",
                           headers=staff_headers).json()
    assert dashboard["completed_lessons_total"] == 1
    assert dashboard["pending_reports"] == 1
    assert dashboard["pending_skill_assessments"] == 1
    assert dashboard["learners_awaiting_readiness"] == 1
    assert client.get("/api/v1/training/dashboard",
                      headers=inst["headers"]).status_code == 403

    inst_dash = client.get("/api/v1/training/instructor/dashboard",
                           headers=inst["headers"]).json()
    assert inst_dash["assigned_learners_count"] == 1
    assert inst_dash["pending_reports_count"] == 1
    assert len(inst_dash["pending_feedback"]) == 1
    learners = client.get("/api/v1/training/instructor/learners",
                          headers=inst["headers"]).json()
    assert learners["total"] == 1
    assert learners["items"][0]["completed_lessons"] == 1
    assert learners["items"][0]["remaining_lessons"] == 19
    assert learners["items"][0]["readiness_status"] == "not_evaluated"

    # Cross-learner access is 403 everywhere.
    for path in ("progress", "lesson-history", "feedback", "skills",
                 "skill-history", "readiness", "recommendations"):
        assert client.get(
            f"/api/v1/training/learners/{learner2['id']}/{path}",
            headers=learner_headers).status_code == 403, path
    assert client.get(
        f"/api/v1/learners/{learner2['id']}/practice-test-history",
        headers=learner_headers).status_code == 403
    # Unrelated instructor cannot view the learner.
    assert client.get(f"/api/v1/training/learners/{learner['id']}/progress",
                      headers=other["headers"]).status_code == 403
    assert client.get(f"/api/v1/training/lessons/{booking['id']}",
                      headers=other["headers"]).status_code == 403
    # Own progress works for the learner.
    assert client.get(f"/api/v1/training/learners/{learner['id']}/progress",
                      headers=learner_headers).status_code == 200


def test_seed_training_idempotent(client, staff_headers):
    from app.core.database import SessionLocal
    from app.seed import seed

    with SessionLocal() as db:
        seed(db)
        seed(db)
    categories = client.get("/api/v1/training/skills/categories",
                            headers=staff_headers).json()
    assert len([c for c in categories if c["vehicle_type"] == "car"]) == 6
    questions = client.get("/api/v1/practice-tests/questions?page_size=100",
                           headers=staff_headers).json()
    assert questions["total"] >= 30
    tests = client.get("/api/v1/practice-tests", headers=staff_headers).json()
    titles = [t["title"] for t in tests]
    assert titles.count("Traffic Signs & Rules Practice") == 1
    assert titles.count("Driving Knowledge Practice") == 1
