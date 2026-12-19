"""Course retrieval/owner edit; trial create/status + enquiry propagation."""
from tests.conftest import make_enquiry


def test_courses_seeded_exactly(client, staff_headers, courses):
    assert len(courses) == 4
    assert courses["two-wheeler"]["price_paise"] == 350000
    assert courses["two-wheeler"]["price_display"] == "₹3,500"
    assert courses["car-learner"]["price_paise"] == 750000
    assert courses["car-learner"]["lessons_count"] == 20
    assert courses["car-licence"]["price_paise"] == 1050000
    assert "RTO test booking assistance" in courses["car-licence"]["features"]
    assert courses["refresher"]["price_paise"] == 70000
    assert courses["refresher"]["price_display"] == "₹700 per lesson"
    assert courses["refresher"]["lessons_count"] is None


def test_course_owner_edit(client, owner_headers, courses):
    course_id = courses["refresher"]["id"]
    updated = client.patch(
        f"/api/v1/courses/{course_id}", json={"price_paise": 80000}, headers=owner_headers
    )
    assert updated.status_code == 200
    assert updated.json()["price_display"] == "₹800 per lesson"
    # Restore the seeded price for other tests.
    client.patch(f"/api/v1/courses/{course_id}", json={"price_paise": 70000},
                 headers=owner_headers)


def test_trial_create_propagates_to_enquiry(client, staff_headers, courses):
    enquiry = make_enquiry(client, staff_headers, courses["car-learner"]["id"])
    response = client.post(
        "/api/v1/trials",
        json={"enquiry_id": enquiry["id"], "prospect_name": "Asha Kumar",
              "phone_number": "9876543210", "vehicle_type": "car",
              "preferred_date": "2026-12-22", "preferred_time": "10:30",
              "pickup_location": "Kakkanad"},
        headers=staff_headers,
    )
    assert response.status_code == 201, response.text
    trial = response.json()
    assert trial["trial_code"] == "TRL-0001"
    assert trial["status"] == "requested"
    detail = client.get(f"/api/v1/enquiries/{enquiry['id']}", headers=staff_headers).json()
    assert detail["status"] == "trial_requested"
    assert detail["trials"][0]["id"] == trial["id"]


def test_trial_schedule_and_complete_propagation(client, staff_headers, courses):
    enquiry = make_enquiry(client, staff_headers, courses["car-learner"]["id"])
    trial = client.post(
        "/api/v1/trials",
        json={"enquiry_id": enquiry["id"], "prospect_name": "Asha Kumar",
              "vehicle_type": "car", "status": "scheduled"},
        headers=staff_headers,
    ).json()
    detail = client.get(f"/api/v1/enquiries/{enquiry['id']}", headers=staff_headers).json()
    assert detail["status"] == "trial_scheduled"

    completed = client.patch(
        f"/api/v1/trials/{trial['id']}",
        json={"status": "completed", "feedback": "Confident", "learner_interest": True},
        headers=staff_headers,
    )
    assert completed.status_code == 200
    assert completed.json()["learner_interest"] is True
    detail = client.get(f"/api/v1/enquiries/{enquiry['id']}", headers=staff_headers).json()
    assert detail["status"] == "trial_completed"


def test_trial_invalid_link_404(client, staff_headers):
    response = client.post(
        "/api/v1/trials",
        json={"enquiry_id": "00000000-0000-0000-0000-000000000001",
              "prospect_name": "Ghost", "vehicle_type": "car"},
        headers=staff_headers,
    )
    assert response.status_code == 404
