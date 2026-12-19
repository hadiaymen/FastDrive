"""Dashboard stats from real data; audit log access + contents."""
from tests.conftest import make_enquiry, make_enrollment, make_learner
from tests.test_documents_signatures import upload


def test_dashboard_stats(client, staff_headers, courses):
    enquiry = make_enquiry(client, staff_headers, courses["car-learner"]["id"])
    learner = make_learner(client, staff_headers, phone="9000000041", status="active")
    make_enrollment(client, staff_headers, learner["id"], courses["car-learner"]["id"])
    upload(client, staff_headers, learner["id"])

    response = client.get("/api/v1/dashboard/stats", headers=staff_headers)
    assert response.status_code == 200
    stats = response.json()
    assert stats["total_enquiries"] == 1
    assert stats["new_enquiries"] == 1
    assert stats["registered_learners"] == 0
    assert stats["active_learners"] == 1
    assert stats["pending_enrollments"] == 1
    assert stats["pending_documents"] == 1
    assert stats["recent_enquiries"][0]["id"] == enquiry["id"]
    assert stats["recent_registrations"][0]["id"] == learner["id"]


def test_audit_logs_owner_only_and_filtered(client, owner_headers, staff_headers, courses):
    enquiry = make_enquiry(client, staff_headers, courses["car-learner"]["id"])
    assert client.get("/api/v1/audit-logs", headers=staff_headers).status_code == 403
    response = client.get(
        f"/api/v1/audit-logs?entity_type=enquiry&entity_id={enquiry['id']}",
        headers=owner_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["total"] >= 1
    assert body["items"][0]["action"] == "enquiry.created"
    assert body["items"][0]["actor_name"] == "Office Staff"
    assert "metadata" in body["items"][0]
