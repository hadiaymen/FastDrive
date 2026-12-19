"""Enquiry create/update/convert, duplicates, learner retrieval."""
from tests.conftest import make_enquiry, make_learner


def test_enquiry_create_normalizes_phone_and_code(client, staff_headers, courses):
    enquiry = make_enquiry(client, staff_headers, courses["car-learner"]["id"],
                           phone="098765 43210")
    assert enquiry["enquiry_code"] == "ENQ-0001"
    assert enquiry["phone_number"] == "+919876543210"
    assert enquiry["status"] == "new"
    assert enquiry["interested_course"]["name"] == "Car Learner"
    assert enquiry["registered_by_name"] == "Office Staff"


def test_enquiry_invalid_phone_422(client, staff_headers, courses):
    response = client.post(
        "/api/v1/enquiries",
        json={"full_name": "Bad Phone", "phone_number": "123", "source": "phone",
              "interested_course_id": courses["car-learner"]["id"],
              "preferred_vehicle_type": "car"},
        headers=staff_headers,
    )
    assert response.status_code == 422


def test_enquiry_duplicate_409_and_force(client, staff_headers, courses):
    first = make_enquiry(client, staff_headers, courses["car-learner"]["id"])
    payload = {"full_name": "Asha Again", "phone_number": "+91 98765-43210",
               "source": "phone", "interested_course_id": courses["car-learner"]["id"],
               "preferred_vehicle_type": "car"}
    duplicate = client.post("/api/v1/enquiries", json=payload, headers=staff_headers)
    assert duplicate.status_code == 409
    assert duplicate.json()["existing_id"] == first["id"]
    forced = client.post("/api/v1/enquiries?force=true", json=payload, headers=staff_headers)
    assert forced.status_code == 201


def test_enquiry_update_status_and_search(client, staff_headers, courses):
    enquiry = make_enquiry(client, staff_headers, courses["car-learner"]["id"])
    updated = client.patch(
        f"/api/v1/enquiries/{enquiry['id']}", json={"status": "contacted"},
        headers=staff_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "contacted"

    listing = client.get("/api/v1/enquiries?search=Asha&status=contacted", headers=staff_headers)
    assert listing.status_code == 200
    body = listing.json()
    assert body["total"] == 1 and body["page"] == 1 and body["page_size"] == 20
    assert body["items"][0]["id"] == enquiry["id"]


def test_enquiry_convert_reuses_data_and_retains_original(client, staff_headers, courses):
    enquiry = make_enquiry(
        client, staff_headers, courses["car-learner"]["id"],
        email="asha@example.com", date_of_birth="2000-05-10", address="Kochi",
        pickup_location="Kakkanad", has_learner_licence=True,
    )
    response = client.post(
        f"/api/v1/enquiries/{enquiry['id']}/convert",
        json={"emergency_contact_name": "Parent", "emergency_contact_phone": "9000000009"},
        headers=staff_headers,
    )
    assert response.status_code == 201, response.text
    learner = response.json()
    assert learner["learner_code"] == "LRN-0001"
    assert learner["full_name"] == "Asha Kumar"
    assert learner["phone_number"] == "+919876543210"
    assert learner["email"] == "asha@example.com"
    assert learner["enquiry_id"] == enquiry["id"]
    assert learner["emergency_contact_phone"] == "+919000000009"
    assert learner["age"] is not None

    detail = client.get(f"/api/v1/enquiries/{enquiry['id']}", headers=staff_headers).json()
    assert detail["status"] == "converted"
    assert detail["converted_learner"]["id"] == learner["id"]
    assert any(entry["action"] == "enquiry.converted" for entry in detail["history"])

    # Double conversion is a conflict.
    again = client.post(f"/api/v1/enquiries/{enquiry['id']}/convert", json={},
                        headers=staff_headers)
    assert again.status_code == 409


def test_learner_duplicate_409_and_force(client, staff_headers):
    first = make_learner(client, staff_headers)
    payload = {"full_name": "Asha Clone", "phone_number": "9876543210",
               "preferred_vehicle_type": "car"}
    duplicate = client.post("/api/v1/learners", json=payload, headers=staff_headers)
    assert duplicate.status_code == 409
    assert duplicate.json()["existing_id"] == first["id"]
    forced = client.post("/api/v1/learners?force=true", json=payload, headers=staff_headers)
    assert forced.status_code == 201
    assert forced.json()["learner_code"] == "LRN-0002"


def test_learner_profile_detail_and_search(client, staff_headers):
    learner = make_learner(client, staff_headers, date_of_birth="2002-01-15")
    detail = client.get(f"/api/v1/learners/{learner['id']}", headers=staff_headers)
    assert detail.status_code == 200
    body = detail.json()
    assert body["age"] >= 23
    assert body["enrollments"] == [] and body["documents"] == [] and body["trials"] == []
    assert any(entry["action"] == "learner.created" for entry in body["history"])

    for query in ("search=LRN-0001", "search=98765", "search=Asha", "status=registered"):
        listing = client.get(f"/api/v1/learners?{query}", headers=staff_headers).json()
        assert listing["total"] == 1, query


def test_learner_update(client, staff_headers):
    learner = make_learner(client, staff_headers)
    updated = client.patch(
        f"/api/v1/learners/{learner['id']}", json={"status": "active"}, headers=staff_headers
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "active"
