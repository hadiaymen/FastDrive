"""Enrollment creation/validation: snapshot, discount, duplicate, age."""
from tests.conftest import make_enrollment, make_learner


def test_enrollment_create_snapshots_price(client, staff_headers, courses):
    learner = make_learner(client, staff_headers)
    enrollment = make_enrollment(
        client, staff_headers, learner["id"], courses["car-learner"]["id"],
        discount_paise=50000,
    )
    assert enrollment["enrollment_code"] == "ENR-0001"
    assert enrollment["course_price_paise"] == 750000
    assert enrollment["discount_paise"] == 50000
    assert enrollment["final_fee_paise"] == 700000
    assert enrollment["learner"]["learner_code"] == learner["learner_code"]
    assert enrollment["course"]["slug"] == "car-learner"
    assert enrollment["terms_accepted"] is False


def test_enrollment_discount_too_large_422(client, staff_headers, courses):
    learner = make_learner(client, staff_headers)
    response = client.post(
        "/api/v1/enrollments",
        json={"learner_id": learner["id"], "course_id": courses["two-wheeler"]["id"],
              "discount_paise": 350001},
        headers=staff_headers,
    )
    assert response.status_code == 422


def test_enrollment_duplicate_active_409(client, staff_headers, courses):
    learner = make_learner(client, staff_headers)
    first = make_enrollment(client, staff_headers, learner["id"],
                            courses["car-learner"]["id"])
    duplicate = client.post(
        "/api/v1/enrollments",
        json={"learner_id": learner["id"], "course_id": courses["car-learner"]["id"]},
        headers=staff_headers,
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["existing_id"] == first["id"]
    # A different course is fine.
    other = make_enrollment(client, staff_headers, learner["id"],
                            courses["refresher"]["id"])
    assert other["enrollment_code"] == "ENR-0002"


def test_enrollment_age_eligibility_422(client, staff_headers, courses):
    young = make_learner(client, staff_headers, phone="9000000011",
                         date_of_birth="2015-06-01")  # ~11 years old
    response = client.post(
        "/api/v1/enrollments",
        json={"learner_id": young["id"], "course_id": courses["car-learner"]["id"]},
        headers=staff_headers,
    )
    assert response.status_code == 422
    assert "minimum age" in response.json()["detail"]


def test_enrollment_unknown_dob_allowed(client, staff_headers, courses):
    learner = make_learner(client, staff_headers)  # no DOB
    enrollment = make_enrollment(client, staff_headers, learner["id"],
                                 courses["car-learner"]["id"])
    assert enrollment["status"] == "draft"


def test_enrollment_update_discount_and_status(client, staff_headers, courses):
    learner = make_learner(client, staff_headers)
    enrollment = make_enrollment(client, staff_headers, learner["id"],
                                 courses["car-learner"]["id"])
    updated = client.patch(
        f"/api/v1/enrollments/{enrollment['id']}",
        json={"discount_paise": 100000, "payment_status": "partially_paid",
              "status": "pending_documents"},
        headers=staff_headers,
    )
    assert updated.status_code == 200
    body = updated.json()
    assert body["final_fee_paise"] == 650000
    assert body["payment_status"] == "partially_paid"
    assert body["status"] == "pending_documents"


def test_enrollment_detail_has_form_signature_null(client, staff_headers, courses):
    learner = make_learner(client, staff_headers)
    enrollment = make_enrollment(client, staff_headers, learner["id"],
                                 courses["car-learner"]["id"])
    detail = client.get(f"/api/v1/enrollments/{enrollment['id']}", headers=staff_headers)
    assert detail.status_code == 200
    assert detail.json()["form"] is None
    assert detail.json()["signature"] is None
