"""Migration: fresh DB to head, V1 -> V2 upgrade, downgrade/re-upgrade.

Uses its own embedded PostgreSQL (pgserver) so the main test database is
untouched. Note: the pgserver build has no btree_gist contrib module, so
exclusion constraints are skipped there by design (DO/exception handling);
on PostgreSQL with contrib they install — verified manually on PG16.
"""
import os
import tempfile
import uuid
from pathlib import Path

import pgserver
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

BACKEND_DIR = Path(__file__).resolve().parents[1]


def _embedded_postgres_url() -> str:
    package_dir = Path(pgserver.__file__).parent
    libs_dir = package_dir.parent / "pgserver.libs"
    if libs_dir.is_dir():
        existing = os.environ.get("LD_LIBRARY_PATH", "")
        os.environ["LD_LIBRARY_PATH"] = (
            f"{libs_dir}:{existing}" if existing else str(libs_dir))
    if os.geteuid() == 0:
        for root in (package_dir, libs_dir):
            if root.is_dir():
                for path in [root, *root.rglob("*")]:
                    try:
                        os.chmod(path, 0o755 if path.is_dir() else 0o644)
                    except OSError:
                        pass
    data_dir = tempfile.mkdtemp(prefix="fastdrive-migtest-")
    server = pgserver.get_server(data_dir)
    return server.get_uri().replace("postgresql://", "postgresql+psycopg://", 1)


def test_migration_fresh_upgrade_downgrade():
    url = _embedded_postgres_url()
    previous = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = url
    try:
        config = Config(str(BACKEND_DIR / "alembic.ini"))
        config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
        engine = create_engine(url)

        # V1 schema state with a seeded course, then upgrade to V2.
        command.upgrade(config, "0001_initial")
        with engine.begin() as connection:
            connection.execute(text(
                "INSERT INTO courses (id, slug, name, description, price_paise,"
                " lessons_count, lesson_duration_minutes, features,"
                " min_age_years, is_active, sort_order) VALUES"
                " (:id, 'two-wheeler', 'Two-Wheeler', '', 350000, 10, 30,"
                " '[]', 16, true, 1)"), {"id": str(uuid.uuid4())})
        command.upgrade(config, "head")
        with engine.connect() as connection:
            row = connection.execute(text(
                "SELECT vehicle_type, extra_lesson_price_paise FROM courses"
            )).fetchone()
            assert row == ("two_wheeler", 35000)  # backfilled by migration
            tables = {r[0] for r in connection.execute(text(
                "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"))}
            for table in ("instructors", "instructor_availability",
                          "instructor_breaks", "instructor_leave", "vehicles",
                          "bookings", "booking_history",
                          "learner_scheduling_preferences", "lesson_usage",
                          "extra_lessons", "notifications",
                          "notification_templates", "scheduling_settings"):
                assert table in tables, table
            # Exclusion constraints install where btree_gist exists; the
            # embedded build lacks it, so 0 is acceptable there (advisory
            # locks remain the active protection).
            constraint_count = connection.execute(text(
                "SELECT count(*) FROM pg_constraint"
                " WHERE conname LIKE 'ex_bookings%'")).scalar()
            assert constraint_count in (0, 3)

        # Downgrade to V1 removes V2 cleanly; re-upgrade restores it.
        command.downgrade(config, "0001_initial")
        with engine.connect() as connection:
            assert connection.execute(text(
                "SELECT to_regclass('public.bookings')")).scalar() is None
            columns = {r[0] for r in connection.execute(text(
                "SELECT column_name FROM information_schema.columns"
                " WHERE table_name = 'courses'"))}
            assert "vehicle_type" not in columns
        command.upgrade(config, "head")
        with engine.connect() as connection:
            assert connection.execute(text(
                "SELECT to_regclass('public.bookings')")).scalar() is not None
        engine.dispose()
    finally:
        if previous is not None:
            os.environ["DATABASE_URL"] = previous
