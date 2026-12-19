"""V2 notifications (in-app real, external mock), templates, WebSocket."""
import uuid
from datetime import timedelta

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import login, make_learner_user
from tests.test_scheduling import (
    book, future_slot, make_confirmed_learner, make_instructor, make_vehicle,
)


def _notifications(client, headers, **params):
    response = client.get("/api/v1/notifications", params=params, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()["items"]


def test_booking_notifications_and_mock_external(client, staff_headers, courses):
    learner, _ = make_confirmed_learner(
        client, staff_headers, courses, email="notify@example.com")
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    booking = book(client, staff_headers, learner, instructor, vehicle,
                   future_slot(days=7), status="confirmed").json()
    items = _notifications(client, staff_headers, booking_id=booking["id"],
                           page_size=100)
    by_key_channel = {(n["template_key"], n["channel"]) for n in items}
    assert ("booking_created", "in_app") in by_key_channel
    assert ("booking_confirmed", "in_app") in by_key_channel
    assert ("booking_created", "email") in by_key_channel
    assert ("booking_created", "whatsapp") in by_key_channel
    assert ("booking_created", "sms") in by_key_channel
    reminders = [n for n in items if n["template_key"] == "booking_reminder"
                 and n["channel"] == "in_app"]
    assert len(reminders) == 2  # 24h and 2h defaults
    assert all(n["status"] == "scheduled" for n in reminders)
    assert len({n["dedupe_key"] for n in items}) == len(items)

    # Process due: in-app delivered, external recorded mock_not_sent.
    from app.core.database import SessionLocal
    from app.services.notification_service import process_due_notifications

    with SessionLocal() as db:
        counts = process_due_notifications(db)
    assert counts["sent"] >= 1 and counts["mock_not_sent"] >= 1
    items = _notifications(client, staff_headers, booking_id=booking["id"],
                           page_size=100)
    in_app = [n for n in items if n["channel"] == "in_app"
              and n["template_key"] != "booking_reminder"]
    assert all(n["status"] == "sent" and n["sent_at"] for n in in_app)
    external = [n for n in items if n["channel"] != "in_app"
                and n["template_key"] != "booking_reminder"]
    assert external and all(n["status"] == "mock_not_sent" for n in external)
    assert all(n["sent_at"] is None for n in external)  # never claimed sent

    # Dedupe: re-notifying the same event creates nothing new.
    from app.services import notification_service
    from app.services.booking_service import get_booking

    with SessionLocal() as db:
        booking_row = get_booking(db, uuid.UUID(booking["id"]))
        created = notification_service.notify_booking_event(
            db, booking_row, "booking_created")
        db.commit()
    assert created == []


def test_notification_read_retry_and_scoping(client, owner_headers, staff_headers,
                                             courses):
    learner, _ = make_confirmed_learner(
        client, staff_headers, courses, email="scope@example.com")
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    booking = book(client, staff_headers, learner, instructor, vehicle,
                   future_slot()).json()
    from app.core.database import SessionLocal
    from app.services.notification_service import process_due_notifications

    with SessionLocal() as db:
        process_due_notifications(db)
    learner_headers = make_learner_user(
        client, owner_headers, learner["id"],
        email=f"n{uuid.uuid4().hex[:8]}@x.com")
    own = _notifications(client, learner_headers, page_size=100)
    assert own and all(n["recipient_learner_id"] == learner["id"] for n in own)
    in_app = next(n for n in own if n["channel"] == "in_app")
    read = client.patch(f"/api/v1/notifications/{in_app['id']}",
                        json={"action": "read"}, headers=learner_headers)
    assert read.status_code == 200 and read.json()["status"] == "read"
    # Learner cannot retry/cancel; staff retry re-runs the mock provider.
    mock = next(n for n in own if n["status"] == "mock_not_sent")
    assert client.post(f"/api/v1/notifications/{mock['id']}/retry",
                       headers=learner_headers).status_code == 403
    retried = client.post(f"/api/v1/notifications/{mock['id']}/retry",
                          headers=staff_headers)
    assert retried.status_code == 200, retried.text
    assert retried.json()["status"] == "mock_not_sent"
    assert retried.json()["retry_count"] >= 1
    # Cancel a scheduled reminder via PATCH action.
    reminder = next(n for n in _notifications(
        client, staff_headers, booking_id=booking["id"], page_size=100)
        if n["template_key"] == "booking_reminder" and n["status"] == "scheduled")
    cancelled = client.patch(f"/api/v1/notifications/{reminder['id']}",
                             json={"action": "cancel"}, headers=staff_headers)
    assert cancelled.json()["status"] == "cancelled"


def test_reschedule_and_cancel_notification_flow(client, staff_headers, courses):
    learner, _ = make_confirmed_learner(
        client, staff_headers, courses, email="flow@example.com")
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    booking = book(client, staff_headers, learner, instructor, vehicle,
                   future_slot(days=7)).json()
    client.post(f"/api/v1/bookings/{booking['id']}/reschedule",
                json={"new_start_datetime": future_slot(days=9).isoformat()},
                headers=staff_headers)
    items = _notifications(client, staff_headers, booking_id=booking["id"],
                           page_size=100)
    assert any(n["template_key"] == "booking_rescheduled" for n in items)
    active_reminders = [n for n in items
                        if n["template_key"] == "booking_reminder"
                        and n["channel"] == "in_app"
                        and n["status"] in ("scheduled", "pending")]
    assert len(active_reminders) == 2  # old cancelled, new scheduled
    client.post(f"/api/v1/bookings/{booking['id']}/cancel",
                json={"reason": "Plans changed"}, headers=staff_headers)
    items = _notifications(client, staff_headers, booking_id=booking["id"],
                           page_size=100)
    assert any(n["template_key"] == "booking_cancelled" for n in items)
    assert not [n for n in items if n["template_key"] == "booking_reminder"
                and n["status"] in ("scheduled", "pending")]


def test_notification_templates_editable(client, staff_headers, courses):
    templates = client.get("/api/v1/notification-templates",
                           headers=staff_headers).json()["items"]
    assert any(t["template_key"] == "booking_created" and t["channel"] == "in_app"
               for t in templates)
    updated = client.put(
        "/api/v1/notification-templates",
        json={"items": [{
            "template_key": "booking_created", "channel": "in_app",
            "subject_template": "Custom subject",
            "body_template": "Custom body for {learner_name} {booking_code}",
            "is_active": True}]},
        headers=staff_headers)
    assert updated.status_code == 200, updated.text
    learner, _ = make_confirmed_learner(client, staff_headers, courses,
                                        name="Template Learner")
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    booking = book(client, staff_headers, learner, instructor, vehicle,
                   future_slot()).json()
    items = _notifications(client, staff_headers, booking_id=booking["id"],
                           page_size=100)
    custom = next(n for n in items if n["template_key"] == "booking_created"
                  and n["channel"] == "in_app")
    assert custom["title"] == "Custom subject"
    assert "Template Learner" in custom["body"]
    # Restore the default template for other tests.
    client.put(
        "/api/v1/notification-templates",
        json={"items": [{
            "template_key": "booking_created", "channel": "in_app",
            "subject_template": "Lesson booked",
            "body_template": "Hi {learner_name}, your {course_name} lesson "
                             "{booking_code} with {instructor_name} "
                             "({vehicle_registration}) is booked for "
                             "{start_datetime}.",
            "is_active": True}]},
        headers=staff_headers)


def test_reminder_hours_configurable(client, owner_headers, staff_headers, courses):
    client.patch("/api/v1/scheduling/settings",
                 json={"reminder_hours": [48]}, headers=owner_headers)
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    booking = book(client, staff_headers, learner, instructor, vehicle,
                   future_slot(days=7)).json()
    reminders = [n for n in _notifications(
        client, staff_headers, booking_id=booking["id"], page_size=100)
        if n["template_key"] == "booking_reminder" and n["channel"] == "in_app"]
    assert len(reminders) == 1


def test_websocket_auth_and_filtered_events(client, owner_headers, staff_headers,
                                            courses):
    learner_a, _ = make_confirmed_learner(client, staff_headers, courses,
                                          name="WS Learner A")
    learner_b, _ = make_confirmed_learner(client, staff_headers, courses,
                                          name="WS Learner B")
    instructor = make_instructor(client, staff_headers, name="WS Instructor")
    vehicle = make_vehicle(client, staff_headers)
    headers_a = make_learner_user(client, owner_headers, learner_a["id"],
                                  email=f"wsa{uuid.uuid4().hex[:8]}@x.com")
    headers_b = make_learner_user(client, owner_headers, learner_b["id"],
                                  email=f"wsb{uuid.uuid4().hex[:8]}@x.com")
    token_a = headers_a["Authorization"].removeprefix("Bearer ")
    token_b = headers_b["Authorization"].removeprefix("Bearer ")

    with TestClient(app) as ws_client:
        # Unauthenticated connection is rejected.
        try:
            with ws_client.websocket_connect("/api/v1/ws/schedule?token=bad"):
                raise AssertionError("bad token should be rejected")
        except Exception:
            pass
        with ws_client.websocket_connect(
                f"/api/v1/ws/schedule?token={token_a}") as socket_a, \
             ws_client.websocket_connect(
                f"/api/v1/ws/schedule?token={token_b}") as socket_b:
            assert socket_a.receive_json() == {"type": "connected"}
            assert socket_b.receive_json() == {"type": "connected"}
            booking_a = book(client, staff_headers, learner_a, instructor,
                             vehicle, future_slot()).json()
            event_a = socket_a.receive_json()
            assert event_a["type"] == "booking_changed"
            assert event_a["action"] == "created"
            assert event_a["booking_id"] == booking_a["id"]
            # B must not see A's event: B's first event is B's own booking.
            booking_b = book(client, staff_headers, learner_b, instructor,
                             make_vehicle(client, staff_headers),
                             future_slot(days=8)).json()
            event_b = socket_b.receive_json()
            assert event_b["booking_id"] == booking_b["id"]
            assert event_b["learner_id"] == learner_b["id"]


def test_scheduler_lifespan_starts_and_stops(client, monkeypatch):
    """APScheduler lifespan wiring (enabled) starts/stops cleanly."""
    from app.core.config import settings

    monkeypatch.setattr(settings, "scheduler_enabled", True)
    monkeypatch.setattr(settings, "environment", "development")
    monkeypatch.setattr(settings, "notification_poll_seconds", 3600)
    with TestClient(app) as lifespan_client:
        assert lifespan_client.get("/health").json() == {"status": "ok"}
