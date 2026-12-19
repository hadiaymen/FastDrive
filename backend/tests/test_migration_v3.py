"""Migration: V2 -> V3 upgrade (guardian role), downgrade, re-upgrade."""
import os
import uuid
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

from tests.test_migration_v2 import _embedded_postgres_url

BACKEND_DIR = Path(__file__).resolve().parents[1]
V3_TABLES = (
    "lesson_feedback", "skill_categories", "driving_skills",
    "skill_assessments", "training_recommendations", "theory_categories",
    "theory_questions", "theory_answer_options", "practice_tests",
    "practice_test_attempts", "practice_test_responses",
    "readiness_assessments", "guardian_access",
)


def test_migration_v2_to_v3_and_back():
    url = _embedded_postgres_url()
    previous = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = url
    try:
        config = Config(str(BACKEND_DIR / "alembic.ini"))
        config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
        engine = create_engine(url)

        command.upgrade(config, "0002_v2_scheduling")
        command.upgrade(config, "head")
        with engine.begin() as connection:
            tables = {r[0] for r in connection.execute(text(
                "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"))}
            for table in V3_TABLES:
                assert table in tables, table
            # Guardian role accepted; bogus role rejected by the CHECK.
            connection.execute(text(
                "INSERT INTO users (id, email, password_hash, full_name,"
                " role, is_active) VALUES (:id, 'g@example.com', 'x',"
                " 'Guardian', 'guardian', true)"), {"id": str(uuid.uuid4())})
        with engine.connect() as connection:
            try:
                connection.execute(text(
                    "INSERT INTO users (id, email, password_hash, full_name,"
                    " role, is_active) VALUES (:id, 'bad@example.com', 'x',"
                    " 'Bad', 'superuser', true)"), {"id": str(uuid.uuid4())})
                connection.commit()
                raise AssertionError("bogus role should violate ck_users_role")
            except Exception as exc:  # noqa: BLE001 - check constraint fires
                assert "ck_users_role" in str(exc)

        # Downgrade removes V3 (and guardian users); re-upgrade restores.
        command.downgrade(config, "0002_v2_scheduling")
        with engine.connect() as connection:
            assert connection.execute(text(
                "SELECT to_regclass('public.lesson_feedback')")).scalar() is None
            assert connection.execute(text(
                "SELECT count(*) FROM users WHERE role = 'guardian'"
            )).scalar() == 0
        command.upgrade(config, "head")
        with engine.connect() as connection:
            assert connection.execute(text(
                "SELECT to_regclass('public.guardian_access')")).scalar() is not None
        engine.dispose()
    finally:
        if previous is not None:
            os.environ["DATABASE_URL"] = previous
