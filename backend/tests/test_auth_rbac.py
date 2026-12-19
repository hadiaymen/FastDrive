"""Auth login/me/401 and RBAC matrix spot checks."""
from tests.conftest import make_learner, make_learner_user


def test_login_success_and_me(client, owner_headers):
    response = client.get("/api/v1/auth/me", headers=owner_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["email"] == "owner@firstgear.local"
    assert body["role"] == "owner"
    assert "password_hash" not in body


def test_login_wrong_password_401(client):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "owner@firstgear.local", "password": "wrong-password"},
    )
    assert response.status_code == 401


def test_unauthenticated_401(client):
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/enquiries").status_code == 401
    assert client.get("/api/v1/courses").status_code == 401


def test_logout(client, owner_headers):
    response = client.post("/api/v1/auth/logout", headers=owner_headers)
    assert response.status_code == 200
    assert response.json() == {"detail": "Logged out"}


def test_instructor_has_no_admin_access(client, instructor_headers):
    for path in ("/api/v1/enquiries", "/api/v1/learners", "/api/v1/trials",
                 "/api/v1/enrollments", "/api/v1/documents", "/api/v1/dashboard/stats"):
        assert client.get(path, headers=instructor_headers).status_code == 403, path
    # ...but courses and own profile are allowed.
    assert client.get("/api/v1/courses", headers=instructor_headers).status_code == 200
    assert client.get("/api/v1/auth/me", headers=instructor_headers).status_code == 200


def test_staff_cannot_manage_users_or_courses(client, staff_headers, courses):
    assert client.get("/api/v1/users", headers=staff_headers).status_code == 403
    course_id = courses["car-learner"]["id"]
    response = client.patch(
        f"/api/v1/courses/{course_id}", json={"price_paise": 1}, headers=staff_headers
    )
    assert response.status_code == 403
    assert client.get("/api/v1/audit-logs", headers=staff_headers).status_code == 403


def test_owner_can_create_user_and_duplicate_email_409(client, owner_headers):
    payload = {"email": "newstaff@example.com", "password": "NewStaff123!",
               "full_name": "New Staff", "role": "office_staff"}
    assert client.post("/api/v1/users", json=payload, headers=owner_headers).status_code == 201
    duplicate = client.post("/api/v1/users", json=payload, headers=owner_headers)
    assert duplicate.status_code == 409
    assert "existing_id" in duplicate.json()


def test_learner_role_scoped_to_own_record(client, owner_headers, staff_headers):
    own = make_learner(client, staff_headers, phone="9000000001", name="Own Learner")
    other = make_learner(client, staff_headers, phone="9000000002", name="Other Learner")
    learner_headers = make_learner_user(client, owner_headers, own["id"])

    assert client.get(f"/api/v1/learners/{own['id']}", headers=learner_headers).status_code == 200
    assert client.get(f"/api/v1/learners/{other['id']}", headers=learner_headers).status_code == 403
    assert client.get("/api/v1/learners", headers=learner_headers).status_code == 403
    assert client.get("/api/v1/enquiries", headers=learner_headers).status_code == 403
    assert client.get("/api/v1/dashboard/stats", headers=learner_headers).status_code == 403
