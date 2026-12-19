"""V2 scheduling: instructors, vehicles, bookings, availability, RBAC."""
import threading
import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import login, make_enrollment, make_learner, make_learner_user

IST = ZoneInfo("Asia/Kolkata")
_counter = [1000]


def _phone() -> str:
    _counter[0] += 1
    return f"98{_counter[0]:08d}"


def future_slot(days: int = 7, hour: int = 10, minute: int = 0) -> datetime:
    """A future school-local datetime (instructors work 06:00-20:00 daily)."""
    day = (datetime.now(IST) + timedelta(days=days)).date()
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=IST)


def make_instructor(client, headers, name="Test Instructor", gender="female",
                    vehicle_types=("car",), user_id=None, breaks=None, leave=None,
                    availability=None):
    payload = {
        "full_name": name, "gender": gender,
        "vehicle_types": list(vehicle_types),
        "qualification": "Certified driving instructor",
        "availability": availability if availability is not None else [
            {"weekday": d, "start_time": "06:00:00", "end_time": "20:00:00",
             "is_available": True} for d in range(7)],
    }
    if user_id:
        payload["user_id"] = user_id
    if breaks is not None:
        payload["breaks"] = breaks
    if leave is not None:
        payload["leave"] = leave
    response = client.post("/api/v1/instructors", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def make_vehicle(client, headers, vehicle_type="car", registration=None, **extra):
    registration = registration or f"KL-39-T-{uuid.uuid4().hex[:6].upper()}"
    response = client.post(
        "/api/v1/vehicles",
        json={"registration_number": registration, "vehicle_type": vehicle_type,
              "model": "Test Vehicle", "transmission_type": "manual", **extra},
        headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def make_confirmed_learner(client, headers, courses, slug="car-learner",
                           name="Asha Kumar", email=None):
    """Learner + confirmed enrollment; returns (learner, enrollment)."""
    learner = make_learner(
        client, headers, phone=_phone(), name=name,
        **({"email": email} if email else {}))
    enrollment = make_enrollment(
        client, headers, learner["id"], courses[slug]["id"], status="confirmed")
    return learner, enrollment


def book(client, headers, learner, instructor, vehicle, start, **extra):
    payload = {
        "learner_id": learner["id"], "instructor_id": instructor["id"],
        "vehicle_id": vehicle["id"], "start_datetime": start.isoformat(), **extra}
    return client.post("/api/v1/bookings", json=payload, headers=headers)


def balance(client, headers, learner_id):
    response = client.get(
        f"/api/v1/learners/{learner_id}/lesson-balance", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


# --- seed / courses ----------------------------------------------------------
def test_seed_sample_fleet_and_instructors(client, staff_headers):
    instructors = client.get(
        "/api/v1/instructors?page_size=100", headers=staff_headers).json()
    samples = [i for i in instructors["items"]
               if i["full_name"].startswith("Sample Instructor")]
    assert len(samples) >= 6
    assert {i["gender"] for i in samples} == {"female", "male"}
    assert all(len(i["availability"]) == 6 for i in samples)  # Mon-Sat
    assert all(len(i["breaks"]) == 6 for i in samples)  # lunch breaks
    vehicles = client.get(
        "/api/v1/vehicles?page_size=100", headers=staff_headers).json()
    sample_cars = [v for v in vehicles["items"]
                   if v["registration_number"].startswith("SAMPLE-CAR-")]
    sample_scooters = [v for v in vehicles["items"]
                       if v["registration_number"].startswith("SAMPLE-SCOOTER-")]
    assert len(sample_cars) == 12 and len(sample_scooters) == 6
    assert all("SAMPLE" in (v["notes"] or "") for v in sample_cars)


def test_seed_rerun_preserves_owner_edits(client, owner_headers, staff_headers):
    from app.core.database import SessionLocal
    from app.seed import seed

    vehicles = client.get(
        "/api/v1/vehicles?page_size=100", headers=staff_headers).json()["items"]
    sample = next(v for v in vehicles
                  if v["registration_number"] == "SAMPLE-CAR-01")
    response = client.patch(
        f"/api/v1/vehicles/{sample['id']}/status",
        json={"status": "under_maintenance"}, headers=staff_headers)
    assert response.status_code == 200
    with SessionLocal() as db:
        seed(db)
        seed(db)
    after = client.get(
        f"/api/v1/vehicles/{sample['id']}", headers=staff_headers).json()
    assert after["operational_status"] == "under_maintenance"  # not overwritten
    total = client.get(
        "/api/v1/vehicles?page_size=100", headers=staff_headers).json()["total"]
    assert total == 18  # no duplicates on rerun


def test_course_vehicle_type_and_extra_price(client, owner_headers, staff_headers,
                                             courses):
    assert courses["two-wheeler"]["vehicle_type"] == "two_wheeler"
    assert courses["car-learner"]["vehicle_type"] == "car"
    assert courses["car-learner"]["extra_lesson_price_paise"] == 50000
    assert courses["refresher"]["extra_lesson_price_paise"] == 70000
    course_id = courses["car-learner"]["id"]
    denied = client.patch(f"/api/v1/courses/{course_id}",
                          json={"extra_lesson_price_paise": 60000},
                          headers=staff_headers)
    assert denied.status_code == 403
    updated = client.patch(f"/api/v1/courses/{course_id}",
                           json={"extra_lesson_price_paise": 60000},
                           headers=owner_headers)
    assert updated.status_code == 200
    assert updated.json()["extra_lesson_price_paise"] == 60000
    client.patch(f"/api/v1/courses/{course_id}",
                 json={"extra_lesson_price_paise": 50000}, headers=owner_headers)


# --- instructors / vehicles --------------------------------------------------
def test_instructor_crud_and_gender_privacy(client, owner_headers, staff_headers,
                                            instructor_headers, courses):
    instructor = make_instructor(client, staff_headers, name="Privacy Instructor")
    assert instructor["instructor_code"].startswith("INS-")
    assert instructor["gender"] == "female"  # staff sees gender
    assert len(instructor["availability"]) == 7

    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    learner_headers = make_learner_user(
        client, owner_headers, learner["id"], email=f"l{uuid.uuid4().hex[:8]}@x.com")
    assert client.get("/api/v1/instructors",
                      headers=learner_headers).status_code == 403
    assert client.get(f"/api/v1/instructors/{instructor['id']}",
                      headers=learner_headers).status_code == 403
    # Unlinked instructor login sees no instructor records.
    own = client.get("/api/v1/instructors", headers=instructor_headers).json()
    assert own["total"] == 0
    # Learner/instructor cannot manage instructors.
    assert client.post("/api/v1/instructors", json={"full_name": "X"},
                       headers=learner_headers).status_code == 403
    assert client.patch(f"/api/v1/instructors/{instructor['id']}",
                        json={"is_active": False},
                        headers=instructor_headers).status_code == 403

    # Availability replace + break + leave endpoints.
    replaced = client.put(
        f"/api/v1/instructors/{instructor['id']}/availability",
        json={"availability": [{"weekday": 0, "start_time": "07:00:00",
                                "end_time": "12:00:00", "is_available": True}]},
        headers=staff_headers)
    assert replaced.status_code == 200 and len(replaced.json()) == 1
    brk = client.post(
        f"/api/v1/instructors/{instructor['id']}/breaks",
        json={"break_date": "2027-01-05", "start_time": "13:00:00",
              "end_time": "14:00:00", "reason": "Personal"},
        headers=staff_headers)
    assert brk.status_code == 201, brk.text
    assert client.delete(
        f"/api/v1/instructors/{instructor['id']}/breaks/{brk.json()['id']}",
        headers=staff_headers).status_code == 204
    bad_break = client.post(
        f"/api/v1/instructors/{instructor['id']}/breaks",
        json={"weekday": 1, "break_date": "2027-01-05",
              "start_time": "13:00:00", "end_time": "14:00:00"},
        headers=staff_headers)
    assert bad_break.status_code == 422


def test_vehicle_crud_and_status_rules(client, staff_headers, courses):
    vehicle = make_vehicle(client, staff_headers)
    assert vehicle["vehicle_code"].startswith("VEH-")
    assert vehicle["status"] == "available"
    assert vehicle["availability_status"] == "available"
    duplicate = client.post(
        "/api/v1/vehicles",
        json={"registration_number": vehicle["registration_number"],
              "vehicle_type": "car"}, headers=staff_headers)
    assert duplicate.status_code == 409
    booked = client.patch(f"/api/v1/vehicles/{vehicle['id']}/status",
                          json={"status": "booked"}, headers=staff_headers)
    assert booked.status_code == 422  # booked is derived, never manual
    maintenance = client.patch(f"/api/v1/vehicles/{vehicle['id']}/status",
                               json={"status": "under_maintenance"},
                               headers=staff_headers)
    assert maintenance.json()["status"] == "under_maintenance"
    # Maintenance vehicle cannot be booked.
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    instructor = make_instructor(client, staff_headers)
    response = book(client, staff_headers, learner, instructor, vehicle,
                    future_slot())
    assert response.status_code == 409
    assert response.json()["resource"] == "vehicle"


def test_vehicle_display_status_booked_when_lesson_current(
        client, staff_headers, courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    start = datetime.now(IST) - timedelta(minutes=10)
    start = start.replace(second=0, microsecond=0)
    if not (6 <= start.hour < 19):  # keep inside test working hours
        start = future_slot(days=1)
        response = book(client, staff_headers, learner, instructor, vehicle, start)
        assert response.status_code == 201, response.text
        return
    response = book(client, staff_headers, learner, instructor, vehicle, start)
    assert response.status_code == 201, response.text
    fetched = client.get(f"/api/v1/vehicles/{vehicle['id']}",
                         headers=staff_headers).json()
    assert fetched["status"] == "booked"
    assert fetched["operational_status"] == "available"
    assert fetched["upcoming_bookings_count"] >= 1


# --- booking creation rules --------------------------------------------------
def test_booking_happy_path_and_balance_reservation(client, staff_headers, courses):
    learner, enrollment = make_confirmed_learner(
        client, staff_headers, courses, email="asha@example.com")
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    start = future_slot()
    response = book(client, staff_headers, learner, instructor, vehicle, start,
                    pickup_location="Home", status="confirmed")
    assert response.status_code == 201, response.text
    booking = response.json()
    assert booking["booking_code"].startswith("BKG-")
    assert booking["status"] == "confirmed"
    assert booking["lesson_type"] == "included"
    assert booking["lesson_duration_minutes"] == 45
    end = datetime.fromisoformat(booking["end_datetime"])
    assert end - datetime.fromisoformat(booking["start_datetime"]) == timedelta(minutes=45)
    assert booking["enrollment_id"] == enrollment["id"]
    bal = balance(client, staff_headers, learner["id"])
    assert bal["total_lessons"] == 20
    assert bal["upcoming_lessons"] == 1
    assert bal["used_lessons"] == 0  # reserved, not used
    assert bal["remaining_lessons"] == 19
    history = client.get(f"/api/v1/bookings/{booking['id']}/history",
                         headers=staff_headers).json()
    assert [h["action"] for h in history] == ["created"]


def test_booking_requires_confirmed_enrollment(client, staff_headers, courses):
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    # No enrollment at all.
    learner = make_learner(client, staff_headers, phone=_phone())
    response = book(client, staff_headers, learner, instructor, vehicle,
                    future_slot())
    assert response.status_code == 422
    assert "confirmed enrollment" in response.json()["detail"]
    # Draft enrollment.
    enrollment = make_enrollment(
        client, staff_headers, learner["id"], courses["car-learner"]["id"])
    response = book(client, staff_headers, learner, instructor, vehicle,
                    future_slot(), enrollment_id=enrollment["id"])
    assert response.status_code == 422
    # Ambiguous: two confirmed enrollments, none specified.
    confirmed = client.patch(
        f"/api/v1/enrollments/{enrollment['id']}",
        json={"status": "confirmed"}, headers=staff_headers)
    assert confirmed.status_code == 200, confirmed.text
    make_enrollment(client, staff_headers, learner["id"],
                    courses["car-licence"]["id"], status="confirmed")
    response = book(client, staff_headers, learner, instructor, vehicle,
                    future_slot())
    assert response.status_code == 422
    assert "multiple" in response.json()["detail"]


def test_booking_overlap_conflicts_name_resource(client, staff_headers, courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    other, _ = make_confirmed_learner(client, staff_headers, courses,
                                      name="Other Learner")
    instructor = make_instructor(client, staff_headers)
    instructor2 = make_instructor(client, staff_headers, name="Second Instructor",
                                 gender="male")
    vehicle = make_vehicle(client, staff_headers)
    vehicle2 = make_vehicle(client, staff_headers)
    start = future_slot()
    assert book(client, staff_headers, learner, instructor, vehicle,
                start).status_code == 201
    # Same instructor, different learner/vehicle.
    clash = book(client, staff_headers, other, instructor, vehicle2, start)
    assert clash.status_code == 409 and clash.json()["resource"] == "instructor"
    # Same vehicle, different learner/instructor.
    clash = book(client, staff_headers, other, instructor2, vehicle, start)
    assert clash.status_code == 409 and clash.json()["resource"] == "vehicle"
    # Same learner, different instructor/vehicle.
    clash = book(client, staff_headers, learner, instructor2, vehicle2, start)
    assert clash.status_code == 409 and clash.json()["resource"] == "learner"
    # Back-to-back is fine.
    assert book(client, staff_headers, other, instructor, vehicle,
                start + timedelta(minutes=45)).status_code == 201


def test_booking_working_hours_break_leave_qualification(
        client, staff_headers, courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    vehicle = make_vehicle(client, staff_headers)
    start = future_slot(hour=10)
    # Outside working hours (availability only 14:00-18:00).
    late_instructor = make_instructor(
        client, staff_headers, name="Afternoon Instructor",
        availability=[{"weekday": d, "start_time": "14:00:00",
                       "end_time": "18:00:00", "is_available": True}
                      for d in range(7)])
    response = book(client, staff_headers, learner, late_instructor, vehicle, start)
    assert response.status_code == 409
    assert response.json()["resource"] == "instructor"
    # Lunch break.
    break_instructor = make_instructor(
        client, staff_headers, name="Break Instructor",
        breaks=[{"weekday": d, "start_time": "13:00:00", "end_time": "14:00:00",
                 "reason": "Lunch"} for d in range(7)])
    response = book(client, staff_headers, learner, break_instructor, vehicle,
                    future_slot(hour=13, minute=15))
    assert response.status_code == 409
    assert "break" in response.json()["detail"].lower()
    # Approved leave blocks; pending leave does not.
    leave_start = future_slot(days=7, hour=0)
    leave_end = future_slot(days=8, hour=0)
    leave_instructor = make_instructor(
        client, staff_headers, name="Leave Instructor",
        leave=[{"start_datetime": leave_start.isoformat(),
                "end_datetime": leave_end.isoformat(), "reason": "Trip",
                "approval_status": "approved"}])
    response = book(client, staff_headers, learner, leave_instructor, vehicle, start)
    assert response.status_code == 409
    assert "leave" in response.json()["detail"].lower()
    pending_instructor = make_instructor(
        client, staff_headers, name="Pending Leave Instructor",
        leave=[{"start_datetime": leave_start.isoformat(),
                "end_datetime": leave_end.isoformat(), "reason": "Trip",
                "approval_status": "pending"}])
    assert book(client, staff_headers, learner, pending_instructor, vehicle,
                start).status_code == 201
    # Qualification + vehicle type mismatch.
    scooter_instructor = make_instructor(
        client, staff_headers, name="Scooter Instructor",
        vehicle_types=("two_wheeler",))
    response = book(client, staff_headers, learner, scooter_instructor,
                    make_vehicle(client, staff_headers), future_slot(days=9))
    assert response.status_code == 422
    car_instructor = make_instructor(client, staff_headers, name="Car Instructor")
    scooter = make_vehicle(client, staff_headers, vehicle_type="two_wheeler")
    response = book(client, staff_headers, learner, car_instructor, scooter,
                    future_slot(days=9))
    assert response.status_code == 422


def test_gender_preference_never_silently_substituted(
        client, staff_headers, courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    vehicle = make_vehicle(client, staff_headers)
    male = make_instructor(client, staff_headers, name="Male Instructor",
                           gender="male")
    female = make_instructor(client, staff_headers, name="Female Instructor",
                             gender="female")
    prefs = client.put(
        f"/api/v1/learners/{learner['id']}/preferences",
        json={"preferred_days": [0, 2], "preferred_time_ranges": [],
              "preferred_instructor_gender": "female",
              "special_notes": "Prefers a woman instructor"},
        headers=staff_headers)
    assert prefs.status_code == 200, prefs.text
    assert prefs.json()["preferred_instructor_gender"] == "female"

    start = future_slot()
    rejected = book(client, staff_headers, learner, male, vehicle, start)
    assert rejected.status_code == 422
    assert "prefers a female instructor" in rejected.json()["detail"]
    no_reason = book(client, staff_headers, learner, male, vehicle, start,
                     override_preference=True)
    assert no_reason.status_code == 422
    overridden = book(client, staff_headers, learner, male, vehicle, start,
                      override_preference=True,
                      override_reason="Learner agreed on phone")
    assert overridden.status_code == 201, overridden.text
    history = client.get(
        f"/api/v1/bookings/{overridden.json()['id']}/history",
        headers=staff_headers).json()
    assert "created" in [h["action"] for h in history]
    # Matching instructor needs no override.
    assert book(client, staff_headers, learner, female,
                make_vehicle(client, staff_headers),
                future_slot(days=8)).status_code == 201
    # Availability warns when no matching instructor is free (deactivate
    # every female instructor, including seeded samples).
    all_instructors = client.get(
        "/api/v1/instructors?page_size=100", headers=staff_headers).json()["items"]
    for entry in all_instructors:
        if entry["gender"] == "female" and entry["is_active"]:
            client.patch(f"/api/v1/instructors/{entry['id']}",
                         json={"is_active": False}, headers=staff_headers)
    availability = client.get(
        "/api/v1/availability",
        params={"start_datetime": future_slot(days=10).isoformat(),
                "end_datetime": future_slot(days=12).isoformat(),
                "learner_id": learner["id"]},
        headers=staff_headers).json()
    assert availability["preference_warning"]
    assert "female" in availability["preference_warning"]


def test_extra_lessons_and_refresher_pricing(client, staff_headers, courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    instructor = make_instructor(client, staff_headers)
    # Exhaust allowance by completing via balance manipulation: book extra
    # explicitly first, then check pricing paths.
    extra = book(client, staff_headers, learner, instructor,
                 make_vehicle(client, staff_headers), future_slot(),
                 lesson_type="extra", payment_reference="UPI-123")
    assert extra.status_code == 201, extra.text
    assert extra.json()["lesson_type"] == "extra"
    assert extra.json()["extra_lesson_price_paise"] == 50000  # course extra price
    explicit = book(client, staff_headers, learner, instructor,
                    make_vehicle(client, staff_headers), future_slot(days=8),
                    lesson_type="extra", extra_lesson_price_paise=45000)
    assert explicit.json()["extra_lesson_price_paise"] == 45000
    bal = balance(client, staff_headers, learner["id"])
    assert bal["extra_lessons"] == 2 and bal["extra_lessons_upcoming"] == 2
    assert bal["remaining_lessons"] == 20  # extras don't consume allowance

    # Refresher: pay-per-lesson at course price, 60 minutes.
    refresher_learner, _ = make_confirmed_learner(
        client, staff_headers, courses, slug="refresher", name="Refresher Learner")
    refresher = book(client, staff_headers, refresher_learner, instructor,
                     make_vehicle(client, staff_headers), future_slot(days=9))
    assert refresher.status_code == 201, refresher.text
    assert refresher.json()["lesson_type"] == "extra"
    assert refresher.json()["extra_lesson_price_paise"] == 70000
    assert refresher.json()["lesson_duration_minutes"] == 60
    bal = balance(client, staff_headers, refresher_learner["id"])
    assert bal["total_lessons"] is None and bal["remaining_lessons"] is None


def test_allowance_exhaustion_requires_allow_extra(client, owner_headers,
                                                   staff_headers, courses):
    # Shrink a course allowance via a dedicated course copy is not possible;
    # instead complete 20 lessons is slow — use two-wheeler (10) and book 10.
    learner, _ = make_confirmed_learner(
        client, staff_headers, courses, slug="two-wheeler", name="Scooter Learner")
    instructor = make_instructor(client, staff_headers, name="Scooter Teacher",
                                 vehicle_types=("two_wheeler",))
    vehicle = make_vehicle(client, staff_headers, vehicle_type="two_wheeler")
    for index in range(10):
        response = book(client, staff_headers, learner, instructor, vehicle,
                        future_slot(days=7 + index, hour=10))
        assert response.status_code == 201, response.text
    assert balance(client, staff_headers, learner["id"])["remaining_lessons"] == 0
    rejected = book(client, staff_headers, learner, instructor, vehicle,
                    future_slot(days=20, hour=10))
    assert rejected.status_code == 422
    assert "allowance is exhausted" in rejected.json()["detail"]
    extra = book(client, staff_headers, learner, instructor, vehicle,
                 future_slot(days=20, hour=10), allow_extra=True)
    assert extra.status_code == 201, extra.text
    assert extra.json()["lesson_type"] == "extra"
    assert extra.json()["extra_lesson_price_paise"] == 35000


# --- lifecycle ---------------------------------------------------------------
def test_cancel_early_late_and_request_flow(client, owner_headers, staff_headers,
                                            courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    # Early cancel: allowance returned, no usage.
    booking = book(client, staff_headers, learner, instructor, vehicle,
                   future_slot()).json()
    cancelled = client.post(f"/api/v1/bookings/{booking['id']}/cancel",
                            json={"reason": "Changed plans"},
                            headers=staff_headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert cancelled.json()["cancellation_counts_as_used"] is False
    bal = balance(client, staff_headers, learner["id"])
    assert bal["remaining_lessons"] == 20 and bal["used_lessons"] == 0
    assert bal["cancelled_lessons"] == 1
    # Slot is free again after cancellation.
    assert book(client, staff_headers, learner, instructor, vehicle,
                future_slot()).status_code == 201

    # Learner cancel = request only; staff performs the cancel.
    learner_headers = make_learner_user(
        client, owner_headers, learner["id"],
        email=f"l{uuid.uuid4().hex[:8]}@x.com")
    booking2 = book(client, staff_headers, learner, instructor,
                    make_vehicle(client, staff_headers),
                    future_slot(days=8)).json()
    requested = client.post(f"/api/v1/bookings/{booking2['id']}/cancel",
                            json={"reason": "Sick"}, headers=learner_headers)
    assert requested.status_code == 200
    assert requested.json()["status"] == "scheduled"  # not cancelled yet
    assert requested.json()["cancellation_requested_at"] is not None
    staff_cancel = client.post(f"/api/v1/bookings/{booking2['id']}/cancel",
                               json={"reason": "Learner sick"},
                               headers=staff_headers)
    assert staff_cancel.json()["status"] == "cancelled"

    # Late cancel (within 3h) counts as used.
    soon = (datetime.now(IST) + timedelta(hours=1)).replace(second=0, microsecond=0)
    if not (6 <= soon.hour < 19):
        soon = future_slot(days=1, hour=10)
        # Move threshold instead: set a huge threshold so it counts as late.
        client.patch("/api/v1/scheduling/settings",
                     json={"cancellation_threshold_hours": 24 * 30},
                     headers=owner_headers)
    late_booking = book(client, staff_headers, learner, instructor,
                        make_vehicle(client, staff_headers), soon)
    assert late_booking.status_code == 201, late_booking.text
    late_cancel = client.post(
        f"/api/v1/bookings/{late_booking.json()['id']}/cancel",
        json={"reason": "Last minute"}, headers=staff_headers)
    assert late_cancel.json()["cancellation_counts_as_used"] is True
    bal = balance(client, staff_headers, learner["id"])
    assert bal["used_lessons"] == 1 and bal["late_cancelled_lessons"] == 1


def test_complete_no_show_reschedule_counters(client, staff_headers, courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    booking = book(client, staff_headers, learner, instructor, vehicle,
                   future_slot()).json()
    # Reschedule: no usage change, history preserved.
    rescheduled = client.post(
        f"/api/v1/bookings/{booking['id']}/reschedule",
        json={"new_start_datetime": future_slot(days=9).isoformat(),
              "reason": "Learner request"}, headers=staff_headers)
    assert rescheduled.status_code == 200, rescheduled.text
    assert rescheduled.json()["status"] == "rescheduled"
    assert rescheduled.json()["reschedule_count"] == 1
    bal = balance(client, staff_headers, learner["id"])
    assert bal["used_lessons"] == 0 and bal["upcoming_lessons"] == 1
    assert bal["remaining_lessons"] == 19
    # Reschedule into a conflict fails and leaves the booking untouched.
    other, _ = make_confirmed_learner(client, staff_headers, courses,
                                      name="Blocker")
    blocker = book(client, staff_headers, other, instructor,
                   make_vehicle(client, staff_headers),
                   future_slot(days=10)).json()
    conflict = client.post(
        f"/api/v1/bookings/{booking['id']}/reschedule",
        json={"new_start_datetime": future_slot(days=10).isoformat()},
        headers=staff_headers)
    assert conflict.status_code == 409
    assert conflict.json()["resource"] == "instructor"
    unchanged = client.get(f"/api/v1/bookings/{booking['id']}",
                           headers=staff_headers).json()
    assert unchanged["start_datetime"] == rescheduled.json()["start_datetime"]
    # Complete counts as used exactly once.
    completed = client.post(f"/api/v1/lessons/{booking['id']}/complete",
                            json={}, headers=staff_headers)
    assert completed.json()["status"] == "completed"
    bal = balance(client, staff_headers, learner["id"])
    assert bal["completed_lessons"] == 1 and bal["used_lessons"] == 1
    assert bal["upcoming_lessons"] == 0 and bal["remaining_lessons"] == 19
    again = client.post(f"/api/v1/bookings/{booking['id']}/complete",
                        json={}, headers=staff_headers)
    assert again.status_code == 422
    # No-show counts as used per policy.
    booking2 = book(client, staff_headers, learner, instructor, vehicle,
                    future_slot(days=11)).json()
    no_show = client.post(f"/api/v1/bookings/{booking2['id']}/no-show",
                          json={"reason": "Did not arrive"}, headers=staff_headers)
    assert no_show.json()["status"] == "no_show"
    bal = balance(client, staff_headers, learner["id"])
    assert bal["no_show_lessons"] == 1 and bal["used_lessons"] == 2
    history = client.get(f"/api/v1/bookings/{booking['id']}/history",
                         headers=staff_headers).json()
    assert [h["action"] for h in history] == ["created", "rescheduled", "completed"]


def test_patch_booking_resources_and_confirm(client, staff_headers, courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    other, _ = make_confirmed_learner(client, staff_headers, courses, name="Other")
    instructor = make_instructor(client, staff_headers)
    instructor2 = make_instructor(client, staff_headers, name="Second",
                                 gender="male")
    vehicle = make_vehicle(client, staff_headers)
    start = future_slot()
    booking = book(client, staff_headers, learner, instructor, vehicle, start).json()
    book(client, staff_headers, other, instructor2,
         make_vehicle(client, staff_headers), start)
    conflict = client.patch(f"/api/v1/bookings/{booking['id']}",
                            json={"instructor_id": instructor2["id"]},
                            headers=staff_headers)
    assert conflict.status_code == 409
    assert conflict.json()["resource"] == "instructor"
    updated = client.patch(
        f"/api/v1/bookings/{booking['id']}",
        json={"status": "confirmed", "pickup_location": "Gate",
              "payment_reference": "UPI-9"}, headers=staff_headers)
    assert updated.status_code == 200, updated.text
    assert updated.json()["status"] == "confirmed"
    assert updated.json()["pickup_location"] == "Gate"
    bad_status = client.patch(f"/api/v1/bookings/{booking['id']}",
                              json={"status": "completed"}, headers=staff_headers)
    assert bad_status.status_code == 422


# --- availability ------------------------------------------------------------
def test_availability_endpoint_and_slots(client, staff_headers, courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    instructor = make_instructor(client, staff_headers, name="Avail Instructor")
    vehicle = make_vehicle(client, staff_headers)
    start = future_slot()
    response = client.get(
        "/api/v1/availability",
        params={"start_datetime": start.isoformat(),
                "end_datetime": (start + timedelta(days=2)).isoformat(),
                "learner_id": learner["id"]},
        headers=staff_headers)
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["lesson_duration_minutes"] == 45
    assert data["vehicle_type"] == "car"
    entry = next(e for e in data["instructors"]
                 if e["instructor"]["id"] == instructor["id"])
    assert entry["available"] is True
    assert data["slots"], "expected bookable slots"
    assert all(s["instructor_ids"] and s["vehicle_ids"] for s in data["slots"])
    assert client.get("/api/v1/availability/instructors",
                      params={"start_datetime": start.isoformat()},
                      headers=staff_headers).status_code == 200
    assert client.get("/api/v1/availability/vehicles",
                      params={"start_datetime": start.isoformat()},
                      headers=staff_headers).status_code == 200
    slots = client.get(
        "/api/v1/availability/slots",
        params={"start_datetime": start.isoformat(),
                "end_datetime": (start + timedelta(days=1)).isoformat(),
                "learner_id": learner["id"]},
        headers=staff_headers).json()
    assert slots["slots"]
    # Book the instructor solid at start; availability then reports reasons.
    book(client, staff_headers, learner, instructor, vehicle, start)
    after = client.get(
        "/api/v1/availability",
        params={"start_datetime": start.isoformat(), "learner_id": learner["id"]},
        headers=staff_headers).json()
    entry = next(e for e in after["instructors"]
                 if e["instructor"]["id"] == instructor["id"])
    assert entry["available"] is False and entry["reasons"]


# --- RBAC scoping ------------------------------------------------------------
def test_booking_rbac_scoping_and_id_tamper(client, owner_headers, staff_headers,
                                            courses):
    learner_a, _ = make_confirmed_learner(client, staff_headers, courses,
                                          name="Learner A")
    learner_b, _ = make_confirmed_learner(client, staff_headers, courses,
                                          name="Learner B")
    # Instructor linked to a login.
    email = f"inst{uuid.uuid4().hex[:8]}@x.com"
    created_user = client.post(
        "/api/v1/users",
        json={"email": email, "password": "InstructorPass123!",
              "full_name": "Linked Instructor", "role": "instructor"},
        headers=owner_headers)
    assert created_user.status_code == 201, created_user.text
    instructor = make_instructor(client, staff_headers, name="Linked Instructor",
                                 user_id=created_user.json()["id"])
    other_instructor = make_instructor(client, staff_headers, name="Unlinked",
                                       gender="male")
    vehicle = make_vehicle(client, staff_headers)
    booking_a = book(client, staff_headers, learner_a, instructor, vehicle,
                     future_slot()).json()
    booking_b = book(client, staff_headers, learner_b, other_instructor,
                     make_vehicle(client, staff_headers),
                     future_slot()).json()

    headers_a = make_learner_user(client, owner_headers, learner_a["id"],
                                  email=f"a{uuid.uuid4().hex[:8]}@x.com")
    # Learner sees only own bookings; tampering with B's id is 403.
    listed = client.get("/api/v1/bookings", headers=headers_a).json()
    assert [b["id"] for b in listed["items"]] == [booking_a["id"]]
    assert client.get(f"/api/v1/bookings/{booking_b['id']}",
                      headers=headers_a).status_code == 403
    assert client.get(f"/api/v1/learners/{learner_b['id']}/schedule",
                      headers=headers_a).status_code == 403
    assert client.get(f"/api/v1/learners/{learner_b['id']}/lesson-balance",
                      headers=headers_a).status_code == 403
    assert client.post("/api/v1/bookings", json={
        "learner_id": learner_a["id"], "instructor_id": instructor["id"],
        "vehicle_id": vehicle["id"],
        "start_datetime": future_slot(days=9).isoformat()},
        headers=headers_a).status_code == 403
    assert client.post(f"/api/v1/bookings/{booking_a['id']}/complete",
                       json={}, headers=headers_a).status_code == 403

    instructor_headers = login(client, email, "InstructorPass123!")
    listed = client.get("/api/v1/bookings", headers=instructor_headers).json()
    assert [b["id"] for b in listed["items"]] == [booking_a["id"]]
    own_record = client.get("/api/v1/instructors",
                            headers=instructor_headers).json()
    assert [i["id"] for i in own_record["items"]] == [instructor["id"]]
    assert own_record["items"][0]["gender"] is None  # privacy
    assert client.get(f"/api/v1/instructors/{other_instructor['id']}",
                      headers=instructor_headers).status_code == 403
    assert client.get(f"/api/v1/learners/{learner_a['id']}/preferences",
                      headers=instructor_headers).status_code == 403
    # Instructor completes own assigned booking, not others'.
    assert client.post(f"/api/v1/bookings/{booking_b['id']}/complete",
                       json={}, headers=instructor_headers).status_code == 403
    completed = client.post(f"/api/v1/bookings/{booking_a['id']}/complete",
                            json={}, headers=instructor_headers)
    assert completed.status_code == 200, completed.text
    # Instructor leave request is pending until staff approve.
    leave = client.post(
        f"/api/v1/instructors/{instructor['id']}/leave",
        json={"start_datetime": future_slot(days=20).isoformat(),
              "end_datetime": future_slot(days=21).isoformat(),
              "reason": "Family", "approval_status": "approved"},
        headers=instructor_headers)
    assert leave.status_code == 201, leave.text
    assert leave.json()["approval_status"] == "pending"
    approved = client.patch(
        f"/api/v1/instructors/{instructor['id']}/leave/{leave.json()['id']}",
        json={"approval_status": "approved"}, headers=staff_headers)
    assert approved.json()["approval_status"] == "approved"


def test_preferences_privacy(client, owner_headers, staff_headers, courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    client.put(f"/api/v1/learners/{learner['id']}/preferences",
               json={"preferred_days": [1, 3],
                     "preferred_time_ranges": [
                         {"start_time": "07:00:00", "end_time": "09:00:00"}],
                     "pickup_location": "Home",
                     "preferred_instructor_gender": "female",
                     "special_notes": "Staff only note"},
               headers=staff_headers)
    learner_headers = make_learner_user(
        client, owner_headers, learner["id"],
        email=f"p{uuid.uuid4().hex[:8]}@x.com")
    own = client.get(f"/api/v1/learners/{learner['id']}/preferences",
                     headers=learner_headers).json()
    assert own["preferred_days"] == [1, 3]
    assert own["preferred_instructor_gender"] is None  # staff-only
    assert own["special_notes"] is None
    # Learner edits non-sensitive fields; sensitive ones are not overwritten.
    client.put(f"/api/v1/learners/{learner['id']}/preferences",
               json={"preferred_days": [2], "preferred_time_ranges": [],
                     "pickup_location": "Office",
                     "preferred_instructor_gender": "male",
                     "special_notes": "hacked"},
               headers=learner_headers)
    staff_view = client.get(f"/api/v1/learners/{learner['id']}/preferences",
                            headers=staff_headers).json()
    assert staff_view["preferred_days"] == [2]
    assert staff_view["preferred_instructor_gender"] == "female"
    assert staff_view["special_notes"] == "Staff only note"


def test_dashboard_and_settings(client, owner_headers, staff_headers, courses):
    learner, _ = make_confirmed_learner(client, staff_headers, courses)
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    book(client, staff_headers, learner, instructor, vehicle, future_slot())
    dashboard = client.get("/api/v1/scheduling/dashboard",
                           headers=staff_headers).json()
    for key in ("today_lessons", "upcoming_lessons", "available_instructors",
                "available_vehicles", "pending_confirmations",
                "cancelled_lessons", "rescheduled_lessons",
                "conflicts_requiring_attention", "today_bookings",
                "upcoming_bookings"):
        assert key in dashboard, key
    assert dashboard["upcoming_lessons"] >= 1
    assert dashboard["pending_confirmations"] >= 1
    settings = client.get("/api/v1/scheduling/settings",
                          headers=staff_headers).json()
    assert settings["timezone"] == "Asia/Kolkata"
    assert settings["cancellation_threshold_hours"] == 3
    assert settings["reminder_hours"] == [24, 2]
    assert settings["external_notifications_enabled"] is False
    denied = client.patch("/api/v1/scheduling/settings",
                          json={"cancellation_threshold_hours": 5},
                          headers=staff_headers)
    assert denied.status_code == 403  # owner only
    updated = client.patch("/api/v1/scheduling/settings",
                           json={"cancellation_threshold_hours": 5},
                           headers=owner_headers)
    assert updated.json()["cancellation_threshold_hours"] == 5


def test_concurrent_booking_attempts_exactly_one_succeeds(
        client, staff_headers, courses):
    instructor = make_instructor(client, staff_headers, name="Race Instructor")
    vehicle = make_vehicle(client, staff_headers)
    learners = [
        make_confirmed_learner(client, staff_headers, courses,
                               name=f"Racer {index}")[0]
        for index in range(4)
    ]
    start = future_slot(days=14)
    results: list[int] = []
    lock = threading.Lock()

    def attempt(learner):
        thread_client = TestClient(app)
        response = book(thread_client, staff_headers, learner, instructor,
                        vehicle, start)
        with lock:
            results.append(response.status_code)

    threads = [threading.Thread(target=attempt, args=(learner,))
               for learner in learners]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=60)
    assert sorted(results) == [201, 409, 409, 409], results
    listed = client.get(
        "/api/v1/bookings",
        params={"instructor_id": instructor["id"]}, headers=staff_headers).json()
    assert listed["total"] == 1  # no partial/duplicate bookings


def test_exclusion_constraint_blocks_direct_overlap(client, staff_headers, courses):
    """Database-level backstop where btree_gist is available.

    The embedded pgserver build ships without btree_gist, so there the
    migration skips exclusion constraints (DO/exception handling) and the
    advisory-lock layer is the active protection (proven by the concurrent
    booking test). On PostgreSQL with contrib (e.g. docker postgres:16)
    the constraints install and reject raw overlapping inserts — verified
    manually against system PostgreSQL 16 during development.
    """
    from sqlalchemy.exc import IntegrityError

    from app.core.database import SessionLocal
    from app.models.scheduling import Booking

    learner, enrollment = make_confirmed_learner(client, staff_headers, courses)
    instructor = make_instructor(client, staff_headers)
    vehicle = make_vehicle(client, staff_headers)
    start = future_slot()
    booking = book(client, staff_headers, learner, instructor, vehicle,
                   start).json()
    with SessionLocal() as db:
        db.add(Booking(
            booking_code="BKG-RAW1", learner_id=uuid.UUID(learner["id"]),
            enrollment_id=uuid.UUID(enrollment["id"]),
            course_id=uuid.UUID(courses["car-learner"]["id"]),
            instructor_id=uuid.UUID(instructor["id"]),
            vehicle_id=uuid.UUID(vehicle["id"]),
            start_datetime=datetime.fromisoformat(booking["start_datetime"]),
            end_datetime=datetime.fromisoformat(booking["end_datetime"]),
            lesson_duration_minutes=45, status="scheduled",
            lesson_type="included"))
        try:
            db.commit()
            raised = False
        except IntegrityError:
            db.rollback()
            raised = True
    from sqlalchemy import text

    from app.core.database import engine

    with engine.connect() as connection:
        constraint_count = connection.execute(text(
            "SELECT count(*) FROM pg_constraint "
            "WHERE conname LIKE 'ex_bookings%'")).scalar()
    if constraint_count:
        assert raised, "exclusion constraint should reject overlapping booking"
    else:
        # btree_gist unavailable in this Postgres build: constraints are
        # skipped by design and advisory locks carry the protection.
        assert not raised
