# FastDrive V2 — Backend

FastAPI + SQLAlchemy 2.0 + Alembic + PostgreSQL API for the FirstGear
Driving School Learner Management System. All endpoints live under
`/api/v1`; interactive OpenAPI docs at `/docs`.

## Run locally (without Docker)

Requires Python 3.12 and a PostgreSQL database.

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install --no-cache-dir -r requirements.txt
cp .env.example .env          # then edit DATABASE_URL / JWT_SECRET
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed  # idempotent: courses, owner, sample instructors/fleet
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Dev seed owner (local only, override via `SEED_OWNER_*` env):
`owner@firstgear.local` / `ChangeMe123!`

## Run with Docker Compose (from repo root)

```bash
docker compose up --build
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.seed
```

The backend image serves `uvicorn app.main:app` on port 8000; migrations
and seed are run manually as above (the entrypoint does not auto-migrate).

## Migrations

```bash
.venv/bin/alembic upgrade head                       # apply
.venv/bin/alembic revision --autogenerate -m "msg"   # new migration
.venv/bin/alembic downgrade -1                       # roll back one
```

`DATABASE_URL` must use the `postgresql+psycopg://` scheme (psycopg v3).

## Tests

Tests run against a real embedded PostgreSQL (`pgserver`) with Alembic
migrations applied — no DB mocks.

```bash
.venv/bin/pip install --no-cache-dir -r requirements-dev.txt
.venv/bin/python -m pytest tests/ -q
```

## Configuration

See `.env.example`. Document storage uses S3-compatible object storage
when `S3_BUCKET` is set (presigned download URLs); otherwise files are
kept under `LOCAL_STORAGE_DIR` and served only through the authorized
download endpoint. Money is integer paise everywhere in the API.

## Layout

- `app/core/` — config, security (Argon2 + JWT), database, RBAC dependencies
- `app/models/` — SQLAlchemy models (UUID PKs, human codes ENQ-/LRN-/TRL-/ENR-)
- `app/schemas/` — Pydantic request/response schemas
- `app/api/routes/` — thin HTTP layer
- `app/services/` — business rules, transactions, audit logging
- `app/repositories/` — learner/enquiry queries
- `app/storage/` — S3 + local storage behind one interface
- `app/seed.py` — idempotent seed (4 courses + owner)
- `alembic/` — migrations
- `tests/` — pytest suite

## V2 scheduling

Instructors, vehicles, bookings, availability search, lesson balances,
notifications and a permission-filtered WebSocket (`/api/v1/ws/schedule`)
per `../BUILD-CONTRACT-V2.md`. Key points:

- Times are stored in UTC; recurring availability/breaks are interpreted in
  `SCHOOL_TIMEZONE` (default `Asia/Kolkata`). Weekday Monday=0..Sunday=6.
- Double-booking protection is layered: transaction advisory locks in the
  booking service (deterministic resource order; concurrent attempts yield
  exactly one success and 409s naming the resource) plus PostgreSQL
  exclusion constraints (`tstzrange` + `btree_gist`, migration
  `0002_v2_scheduling`) installed best-effort via DO/exception handling —
  if `btree_gist` is unavailable the migration still succeeds and the
  advisory locks remain the active protection.
- In-app notifications are real. Email/WhatsApp/SMS use a mock provider
  (`NOTIFICATION_PROVIDER=mock`); deliveries are recorded as
  `mock_not_sent` and never actually sent until a real provider is
  implemented. Due notifications are processed by an in-process
  APScheduler job (`SCHEDULER_ENABLED`, `NOTIFICATION_POLL_SECONDS`);
  there is no Redis queue.
- Seed creates clearly-labelled SAMPLE instructors (Mon–Sat availability,
  lunch break) and a sample fleet (12 cars + 6 scooters) only when absent;
  re-running never overwrites owner edits/deactivations. Replace sample
  registrations/instructors with real data before use.
