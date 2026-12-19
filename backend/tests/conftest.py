"""Pytest fixtures: real embedded PostgreSQL (pgserver) + migrations.

The app is imported only after DATABASE_URL points at the embedded
Postgres, and the schema is created by `alembic upgrade head` — exactly
like production. No database mocks anywhere.
"""
import os
import sys
import tempfile
from pathlib import Path

# --- embedded Postgres bootstrap (before importing the app) -------------
def _prepare_pgserver() -> str:
    """Start pgserver and return a SQLAlchemy URL for it.

    On root-run VMs pgserver drops privileges to a `pgserver` user, so the
    package files must be world-readable and its bundled libs on
    LD_LIBRARY_PATH. Harmless no-ops in normal (non-root) environments.
    """
    import pgserver

    package_dir = Path(pgserver.__file__).parent
    libs_dir = package_dir.parent / "pgserver.libs"
    if libs_dir.is_dir():
        existing = os.environ.get("LD_LIBRARY_PATH", "")
        os.environ["LD_LIBRARY_PATH"] = f"{libs_dir}:{existing}" if existing else str(libs_dir)
    if os.geteuid() == 0:
        for root in (package_dir, libs_dir):
            if root.is_dir():
                for path in [root, *root.rglob("*")]:
                    try:
                        os.chmod(path, 0o755 if path.is_dir() else 0o644)
                    except OSError:
                        pass
        for parent in Path(__file__).resolve().parents:
            try:
                os.chmod(parent, os.stat(parent).st_mode | 0o111)
            except OSError:
                pass
    data_dir = tempfile.mkdtemp(prefix="fastdrive-pgtest-")
    server = pgserver.get_server(data_dir)
    uri = server.get_uri()  # postgresql://postgres:@/postgres?host=/tmp/...
    return uri.replace("postgresql://", "postgresql+psycopg://", 1)


os.environ["DATABASE_URL"] = _prepare_pgserver()
os.environ["JWT_SECRET"] = "test-secret"
os.environ["LOCAL_STORAGE_DIR"] = tempfile.mkdtemp(prefix="fastdrive-storage-")
os.environ.pop("S3_BUCKET", None)
os.environ["SCHEDULER_ENABLED"] = "false"
os.environ["ENVIRONMENT"] = "test"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import bindparam, text  # noqa: E402

BACKEND_DIR = Path(__file__).resolve().parents[1]

# Apply migrations to the fresh embedded Postgres, then seed.
_alembic_config = Config(str(BACKEND_DIR / "alembic.ini"))
_alembic_config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
command.upgrade(_alembic_config, "head")

from app.core.database import SessionLocal, engine  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402
from app.models.user import User  # noqa: E402
from app.seed import seed  # noqa: E402

with SessionLocal() as _db:
    seed(_db)
    for email, name, role in [
        ("staff@firstgear.local", "Office Staff", "office_staff"),
        ("instructor@firstgear.local", "Instructor", "instructor"),
    ]:
        _db.add(User(email=email, password_hash=hash_password("StaffPass123!"),
                     full_name=name, role=role, is_active=True))
    _db.commit()

BASE_USER_EMAILS = ("owner@firstgear.local", "staff@firstgear.local",
                    "instructor@firstgear.local")


@pytest.fixture(autouse=True)
def clean_domain_tables():
    """Reset domain data between tests; keep courses + base users."""
    yield
    with engine.begin() as connection:
        # V3 training rows first (FKs into bookings/learners/users);
        # seeded templates/theory/tests are preserved by natural key.
        for table in ("practice_test_responses", "practice_test_attempts",
                      "training_recommendations", "skill_assessments",
                      "readiness_assessments", "lesson_feedback",
                      "guardian_access"):
            connection.execute(text(f"DELETE FROM {table}"))
        from app.seed_training import (
            CAR_TEMPLATE, PRACTICE_TESTS, THEORY_CATEGORIES, THEORY_QUESTIONS,
            TWO_WHEELER_TEMPLATE,
        )
        seed_category_names = [c[0] for c in CAR_TEMPLATE + TWO_WHEELER_TEMPLATE]
        connection.execute(
            text("DELETE FROM driving_skills WHERE category_id IN "
                 "(SELECT id FROM skill_categories WHERE name NOT IN :names)")
            .bindparams(bindparam("names", expanding=True)),
            {"names": seed_category_names})
        # Skills added by tests into seeded categories: keep only seed skills.
        seed_skill_names = [s[0] for c in CAR_TEMPLATE + TWO_WHEELER_TEMPLATE
                            for s in c[2]]
        connection.execute(
            text("DELETE FROM driving_skills WHERE name NOT IN :names")
            .bindparams(bindparam("names", expanding=True)),
            {"names": seed_skill_names})
        connection.execute(
            text("DELETE FROM skill_categories WHERE name NOT IN :names")
            .bindparams(bindparam("names", expanding=True)),
            {"names": seed_category_names})
        connection.execute(
            text("DELETE FROM practice_tests WHERE title NOT IN :titles")
            .bindparams(bindparam("titles", expanding=True)),
            {"titles": [t["title"] for t in PRACTICE_TESTS]})
        connection.execute(
            text("DELETE FROM theory_questions WHERE question_text NOT IN :texts")
            .bindparams(bindparam("texts", expanding=True)),
            {"texts": [q[2] for q in THEORY_QUESTIONS]})
        connection.execute(
            text("DELETE FROM theory_categories WHERE name NOT IN :names")
            .bindparams(bindparam("names", expanding=True)),
            {"names": [c[0] for c in THEORY_CATEGORIES]})
        for table in ("notifications", "lesson_usage", "extra_lessons",
                      "booking_history", "bookings",
                      "learner_scheduling_preferences",
                      "signature_records", "enrollment_forms", "learner_documents",
                      "enrollments", "trial_lessons", "audit_logs", "learners",
                      "enquiries"):
            connection.execute(text(f"DELETE FROM {table}"))
        connection.execute(text(
            "DELETE FROM instructor_leave WHERE instructor_id IN "
            "(SELECT id FROM instructors WHERE instructor_code NOT LIKE 'INS-S%')"))
        connection.execute(text(
            "DELETE FROM instructor_breaks WHERE instructor_id IN "
            "(SELECT id FROM instructors WHERE instructor_code NOT LIKE 'INS-S%')"))
        connection.execute(text(
            "DELETE FROM instructor_availability WHERE instructor_id IN "
            "(SELECT id FROM instructors WHERE instructor_code NOT LIKE 'INS-S%')"))
        connection.execute(text(
            "UPDATE vehicles SET assigned_instructor_id = NULL "
            "WHERE assigned_instructor_id IN "
            "(SELECT id FROM instructors WHERE instructor_code NOT LIKE 'INS-S%')"))
        connection.execute(text(
            "DELETE FROM instructors WHERE instructor_code NOT LIKE 'INS-S%'"))
        connection.execute(text(
            "DELETE FROM vehicles WHERE vehicle_code NOT LIKE 'VEH-S%'"))
        connection.execute(text(
            "UPDATE vehicles SET operational_status = 'available', "
            "assigned_instructor_id = NULL WHERE vehicle_code LIKE 'VEH-S%'"))
        connection.execute(text(
            "UPDATE instructors SET is_active = true "
            "WHERE instructor_code LIKE 'INS-S%'"))
        connection.execute(text(
            "UPDATE scheduling_settings SET timezone = 'Asia/Kolkata', "
            "cancellation_threshold_hours = 3, "
            "late_cancellation_counts_as_used = true, "
            "no_show_counts_as_used = true, reminder_hours = '[24, 2]'"))
        connection.execute(
            text("DELETE FROM users WHERE email NOT IN :emails").bindparams(
                bindparam("emails", expanding=True)
            ),
            {"emails": list(BASE_USER_EMAILS)},
        )


@pytest.fixture(scope="session")
def client() -> TestClient:
    """HTTP client against the real FastAPI app + embedded Postgres."""
    return TestClient(app)


def login(client: TestClient, email: str, password: str) -> dict:
    """Log in and return Authorization headers."""
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture(scope="session")
def owner_headers(client) -> dict:
    return login(client, "owner@firstgear.local", "ChangeMe123!")


@pytest.fixture(scope="session")
def staff_headers(client) -> dict:
    return login(client, "staff@firstgear.local", "StaffPass123!")


@pytest.fixture(scope="session")
def instructor_headers(client) -> dict:
    return login(client, "instructor@firstgear.local", "StaffPass123!")


@pytest.fixture(scope="session")
def courses(client, owner_headers) -> dict:
    """Seeded courses keyed by slug."""
    response = client.get("/api/v1/courses", headers=owner_headers)
    assert response.status_code == 200, response.text
    return {course["slug"]: course for course in response.json()}


# --- shared builders ------------------------------------------------------
def make_enquiry(client, headers, course_id, phone="9876543210", name="Asha Kumar", **extra):
    """Create an enquiry through the API; returns the response JSON."""
    payload = {
        "full_name": name,
        "phone_number": phone,
        "source": "whatsapp",
        "interested_course_id": course_id,
        "preferred_vehicle_type": "car",
        **extra,
    }
    response = client.post("/api/v1/enquiries", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def make_learner(client, headers, phone="9876543210", name="Asha Kumar", **extra):
    """Create a learner through the API; returns the response JSON."""
    payload = {
        "full_name": name,
        "phone_number": phone,
        "preferred_vehicle_type": "car",
        **extra,
    }
    response = client.post("/api/v1/learners", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def make_enrollment(client, headers, learner_id, course_id, **extra):
    """Create an enrollment through the API; returns the response JSON."""
    payload = {"learner_id": learner_id, "course_id": course_id, **extra}
    response = client.post("/api/v1/enrollments", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def make_learner_user(client, owner_headers, learner_id, email="learner@example.com"):
    """Create a learner-role login linked to a profile; returns headers."""
    response = client.post(
        "/api/v1/users",
        json={"email": email, "password": "LearnerPass123!", "full_name": "Learner User",
              "role": "learner", "learner_id": learner_id},
        headers=owner_headers,
    )
    assert response.status_code == 201, response.text
    return login(client, email, "LearnerPass123!")
