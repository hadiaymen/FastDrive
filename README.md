# FastDrive — Learner, Scheduling & Training Management System (V1 + V2 + V3)

FastDrive is the learner management system for **FirstGear Driving School**
(~120 new learners/month). V1 replaces manual registration, WhatsApp-based
enquiry tracking and physical document folders with one connected system:

1. **Enquiry management** — record, search/filter, status tracking, duplicate
   detection, one-click conversion to a learner (data reused, never re-typed).
2. **Learner profiles** — central record with personal/driving/admin details,
   unique learner IDs (`LRN-0001`), documents, enrollments, trial history.
3. **Trial lessons** — request/schedule/complete tracking linked to enquiries.
4. **Courses & enrollment** — four seeded courses (Two-Wheeler ₹3,500,
   Car Learner ₹7,500, Car + Licence ₹10,500, Refresher ₹700/lesson) priced
   from the database; enrollment snapshots the agreed fee.
5. **Documents** — private ID/address/photo uploads with type/size/magic-byte
   validation, verification workflow, authorized download/preview only.
6. **Digital enrollment forms & signatures** — generated form with a retained
   JSON snapshot (learner, course, fee breakdown, versioned terms), canvas
   signature + explicit consent, signed version locked.

**V2 — Scheduling Management** adds, integrated with the V1 records:

7. **Instructors & availability** — qualifications, weekly working hours,
   breaks, leave, daily/weekly schedules.
8. **Vehicles** — cars/scooters with operational status and schedules
   (seeded sample fleet: 12 cars + 6 scooters with placeholder registrations).
9. **Central calendar** — FullCalendar day/week/month/list views in
   Asia/Kolkata, filters, learner search, click-to-book, live WebSocket
   refresh.
10. **Lesson bookings** — course-driven duration/allowance, availability
    checks, database-level double-booking prevention (PostgreSQL exclusion
    constraints where `btree_gist` is available + transaction advisory locks),
    cancellation policy (default: <3h counts as used), rescheduling with
    preserved history, lesson counters, extra lessons with billing reference.
11. **Learner preferences** — preferred days/times, pickup, woman-instructor
    preference (never silently substituted; explicit staff override with
    reason).
12. **Notifications** — in-app booking/reminder notifications with editable
    templates and APScheduler background processing; email/WhatsApp/SMS are
    behind a provider interface with a mock provider (`mock_not_sent`) until
    real credentials are configured — external delivery is **not active**.

**V3 — Training Management & Learner Progress Tracking** adds, integrated
with V1/V2 records:

13. **Lesson history & instructor feedback** — completed V2 lessons with
    report status (pending/draft/submitted/corrected); structured feedback
    only for completed lessons by the assigned instructor or staff, one
    active report per lesson, drafts, audited corrections, private notes
    hidden from learners/guardians.
14. **Driving skill assessment** — configurable car and two-wheeler skill
    templates (owner-editable), 5-level ratings plus Not Assessed, full
    history with trends, weak/unassessed skill identification.
15. **Learner progress** — separate lesson/skill/theory/readiness
    dimensions with the basis of each calculation shown (never averaged
    into one score), Recharts trend charts from real records,
    recommendations with priority and review tracking.
16. **Theory practice tests** — database question bank (seeded original
    starter questions), configurable tests, backend-scored attempts with
    expiry handling and duplicate-submission prevention, history with
    category performance. Internal practice only — **not** official RTO
    examinations.
17. **Instructor review & readiness** — assigned-learner monitoring,
    pending reports, structured driving-test readiness assessments
    (instructor-submitted, never automatic; internal assessment, not RTO
    certification).
18. **Parent/guardian access** — staff-managed guardian accounts, explicit
    learner link with approval/revocation, audit-logged, read-only
    permitted progress views.

Roles (enforced on the backend): **owner**, **office_staff**, **instructor**
(assigned learners only), **learner** (own records only), **guardian**
(explicitly linked learners only).

Specs: [`SPEC-V1.md`](SPEC-V1.md), [`SPEC-V2.md`](SPEC-V2.md),
[`SPEC-V3.md`](SPEC-V3.md); contracts: [`BUILD-CONTRACT.md`](BUILD-CONTRACT.md),
[`BUILD-CONTRACT-V2.md`](BUILD-CONTRACT-V2.md),
[`BUILD-CONTRACT-V3.md`](BUILD-CONTRACT-V3.md); reports:
[`REPORT-V1.md`](REPORT-V1.md), [`REPORT-V2.md`](REPORT-V2.md),
[`REPORT-V3.md`](REPORT-V3.md).

> **Sample data:** the seed creates 6 clearly-labelled "Sample Instructor"
> records (Mon–Sat 07:00–19:00, lunch break) and 18 placeholder vehicles
> (`SAMPLE-CAR-*`, `SAMPLE-SCOOTER-*`) so scheduling can be exercised
> immediately. Edit/replace them with real instructors and registration
> numbers; re-running the seed never overwrites your edits. No fake learners
> or bookings are seeded. V3 seed adds the car/two-wheeler skill templates,
> theory categories, 36 original starter practice questions and 2 internal
> practice tests (create-if-absent; owner edits survive re-seeding).

## Architecture

```
Browser ──► Next.js 15 frontend (:3000)
              │  Axios + JWT Bearer, TanStack Query, Zustand, RHF + Zod
              ▼
            FastAPI backend (:8000, /api/v1, OpenAPI at /docs)
              │  routes → services (business rules) → repositories → SQLAlchemy
              ├──► PostgreSQL (source of truth; Alembic migrations)
              ├──► Document storage: S3-compatible (boto3, presigned URLs)
              │    or local filesystem fallback (authorized download endpoint)
              ├──► APScheduler (in-process notification/reminder jobs)
              ├──► WebSocket /api/v1/ws/schedule (live timetable updates)
              └──► Redis (reserved; not required by V1/V2 logic)
```

- **Frontend** (`frontend/`): Next.js 15 App Router, React 19, TypeScript
  strict, Tailwind CSS, TanStack Query, Zustand, React Hook Form + Zod,
  Axios, Lucide icons. Standalone build output.
- **Backend** (`backend/`): Python 3.12, FastAPI, SQLAlchemy 2.0 (sync),
  Alembic, Pydantic v2, PyJWT, Argon2 password hashing, boto3.
- **Database**: PostgreSQL, UUID primary keys, human-readable codes
  (`ENQ-`/`LRN-`/`TRL-`/`ENR-`/`INS-`/`VEH-`/`BKG-0001`), money as integer paise, audit log for
  important actions.
- **Storage**: metadata + object key in PostgreSQL, never binaries. Set
  `S3_BUCKET` for S3/MinIO; otherwise files go under `LOCAL_STORAGE_DIR` and
  are served only through the authorized download endpoint.

## Prerequisites

- **Docker path**: Docker + Docker Compose.
- **Non-Docker path**: Python 3.12, Node.js 20+ (developed on Node 24),
  PostgreSQL 16 (any reachable instance).

## Quickstart (Docker)

```bash
cp .env.example .env        # edit secrets before any real deployment
docker compose up --build   # frontend, backend, PostgreSQL, Redis, MinIO
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.seed
```

Then open:

- Frontend: http://localhost:3000
- API docs (OpenAPI): http://localhost:8000/docs
- MinIO console: http://localhost:9001

> **Dev-only login** (seeded owner): `owner@firstgear.local` /
> `ChangeMe123!`. This default exists only for local development. Override it
> with `SEED_OWNER_EMAIL` / `SEED_OWNER_PASSWORD` and change the password
> before any real deployment. Never commit a real `.env`.

Compose wires the backend to MinIO for S3-compatible document storage
(private bucket, created by the `minio-init` service). Remove `S3_BUCKET`
from the backend environment to use local filesystem storage instead.

## Local run (without Docker)

### 1. PostgreSQL

Use any PostgreSQL you control (system install, a container, or an embedded
one for tests) and create a database, e.g. `fastdrive`. You need its
connection URL for `DATABASE_URL` below, in SQLAlchemy form:
`postgresql+psycopg://USER:PASSWORD@HOST:5432/fastdrive`.

### 2. Backend

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env        # set DATABASE_URL and JWT_SECRET
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed   # idempotent: 4 courses + owner user
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Leave all `S3_*` variables unset to use local filesystem document storage
under `LOCAL_STORAGE_DIR` (default `backend/storage/`).

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local  # NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
npm install
npm run dev                 # http://localhost:3000
# or production: npm run build && npm start
```

`NEXT_PUBLIC_API_URL` is inlined into the browser bundle at build time, so
rebuild the frontend if the API URL changes.

## Environment variables

Backend (see `.env.example` / `backend/.env.example` for placeholders):

| Variable | Purpose | Default / notes |
| --- | --- | --- |
| `DATABASE_URL` | SQLAlchemy PostgreSQL URL | required outside compose defaults |
| `JWT_SECRET` | JWT signing secret | **must** be overridden in production |
| `JWT_EXPIRE_MINUTES` | Access-token lifetime | `720` |
| `CORS_ORIGINS` | Comma-separated allowed origins | `http://localhost:3000` |
| `ENVIRONMENT` | `development` / `production` | `development` |
| `LOCAL_STORAGE_DIR` | Local document storage dir | `storage` |
| `S3_ENDPOINT_URL` | S3-compatible endpoint (MinIO etc.) | empty = AWS default |
| `S3_BUCKET` | Document bucket; set = use S3 storage | empty = local fallback |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Storage credentials | — |
| `S3_REGION` | Storage region | — |
| `REDIS_URL` | Reserved for caching/jobs | unused by V1/V2 logic |
| `SCHOOL_TIMEZONE` | Operating timezone for availability/display | `Asia/Kolkata` |
| `SCHEDULER_ENABLED` | APScheduler notification jobs | `true` |
| `NOTIFICATION_POLL_SECONDS` | Reminder/notification poll interval | `60` |
| `NOTIFICATION_PROVIDER` | External notification provider | `mock` (not delivered) |
| `SMTP_*`, `WHATSAPP_*`, `SMS_*` | External provider credentials (placeholders) | unset = mock |
| `SEED_OWNER_EMAIL` / `SEED_OWNER_PASSWORD` / `SEED_OWNER_NAME` | Seed owner account | dev defaults, override |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | Compose PostgreSQL | dev placeholders |
| `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` | Compose MinIO | dev placeholders |

Frontend:

| Variable | Purpose | Default |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | API base URL (build-time) | `http://localhost:8000/api/v1` |

## API overview

All endpoints are under `/api/v1`, require a JWT Bearer token unless noted,
return snake_case JSON, paginate lists as
`{items, total, page, page_size}`, and report errors as `{detail}` (409
duplicate conflicts also carry `existing_id`). Interactive docs:
**http://localhost:8000/docs** (OpenAPI generated by FastAPI).

- Auth/users: `POST /auth/login` (public), `POST /auth/logout`,
  `GET /auth/me`, `GET|POST /users`, `PATCH /users/{id}` (owner)
- Dashboard: `GET /dashboard/stats`
- Enquiries: `POST|GET /enquiries`, `GET|PATCH /enquiries/{id}`,
  `POST /enquiries/{id}/convert`
- Learners: `POST|GET /learners`, `GET|PATCH /learners/{id}`
- Trials: `POST|GET /trials`, `GET|PATCH /trials/{id}`
- Courses: `GET /courses`, `GET|PATCH /courses/{id}` (PATCH owner-only)
- Enrollments: `POST|GET /enrollments`, `GET|PATCH /enrollments/{id}`
- Documents: `POST|GET /learners/{id}/documents`, `GET /documents`,
  `GET /documents/{id}/download`, `PATCH|DELETE /documents/{id}`,
  `POST /documents/{id}/replace`
- Digital forms: `POST|GET /enrollments/{id}/form`,
  `POST /enrollments/{id}/sign`
- Audit: `GET /audit-logs` (owner)
- Scheduling: `GET|POST /instructors`, `GET|PATCH /instructors/{id}`,
  availability/breaks/leave/schedule sub-resources; `GET|POST /vehicles`,
  `GET|PATCH /vehicles/{id}`, `PATCH /vehicles/{id}/status`,
  `GET /vehicles/{id}/schedule`; `GET|POST /bookings`,
  `GET|PATCH /bookings/{id}`, `POST /bookings/{id}/cancel|reschedule|complete|no-show`,
  `GET /bookings/{id}/history`; `GET /availability` (+`/instructors`,
  `/vehicles`, `/slots`); `GET /learners/{id}/schedule|lessons|lesson-balance`,
  `GET|PUT /learners/{id}/preferences`; `GET /scheduling/dashboard`,
  `GET|PATCH /scheduling/settings`; `GET /notifications`,
  `PATCH /notifications/{id}`, `POST /notifications/{id}/retry`,
  `GET|PUT /notification-templates`; WebSocket `GET /ws/schedule?token=…`
- Health: `GET /health`

## Testing

```bash
# Backend — pytest against a real embedded PostgreSQL (pgserver),
# schema built by Alembic migrations, no DB mocks
cd backend
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest -q

# Frontend — Vitest + React Testing Library, typecheck, lint
cd frontend
npm test
npm run typecheck
npm run lint
npm run build

# End-to-end — Playwright against the running frontend + backend + DB
# (spec §17 full journey + error cases + mobile responsive smoke)
cd tests/e2e
npm install
npx playwright install chromium   # once
npm test
```

See [`tests/e2e/README.md`](tests/e2e/README.md) for E2E prerequisites and
environment overrides. Current results are recorded in
[`REPORT-V1.md`](REPORT-V1.md).

## Project structure

```
fastdrive/
├── SPEC-V1.md              # authoritative V1 product specification
├── BUILD-CONTRACT.md       # locked frontend/backend API contract
├── REPORT-V1.md            # V1 completion report (§23)
├── docker-compose.yml      # frontend + backend + PostgreSQL + Redis + MinIO
├── .env.example            # environment template (placeholders only)
├── backend/
│   ├── app/
│   │   ├── main.py         # FastAPI entrypoint
│   │   ├── core/           # config, security, database, dependencies
│   │   ├── models/         # SQLAlchemy models (10 tables)
│   │   ├── schemas/        # Pydantic request/response schemas
│   │   ├── api/routes/     # HTTP layer, one module per domain
│   │   ├── services/       # business rules
│   │   ├── repositories/   # database queries
│   │   ├── storage/        # S3 + local storage backends
│   │   └── seed.py         # idempotent course + owner seed
│   ├── alembic/            # migrations
│   ├── tests/              # pytest (embedded PostgreSQL)
│   ├── requirements.txt / requirements-dev.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── app/            # Next.js routes (login, dashboard, enquiries, …)
│   │   ├── components/     # layout, forms, tables, dialogs, ui
│   │   ├── features/       # domain components (enquiries, enrollment, …)
│   │   ├── services/       # Axios API clients
│   │   ├── hooks/ stores/ schemas/ types/ utils/
│   │   └── __tests__/      # Vitest suites
│   ├── package.json
│   └── Dockerfile          # standalone output
└── tests/e2e/              # Playwright journey + error + responsive specs
```

## Scope boundary & known limitations

V1 implements the six learner modules; V2 adds scheduling (instructors,
vehicles, calendar, bookings, preferences, counters, extra lessons,
notifications, realtime); V3 adds training management (lesson feedback,
skill assessment, progress tracking, theory practice tests, readiness,
guardian access). Licence/RTO automation, full fleet maintenance, payroll,
accounting/GST are later versions and are deliberately not implemented.

Known limitations, honestly:

- **S3 storage is implemented** (boto3, presigned URLs, MinIO in compose) but
  the verification run exercised the **local filesystem fallback**; no live
  S3/MinIO bucket was tested in that environment.
- **Docker files are provided and reviewed** (compose + both Dockerfiles) but
  were **not executed** on the build VM, which has no Docker. The same stack
  was verified running natively (embedded PostgreSQL + uvicorn + Next.js).
- **JWT is stored in browser localStorage** (Zustand persist). httpOnly-cookie
  hardening is future work; keep token lifetime and XSS hygiene in mind.
- **Trial slots are requested/preferred times** (V1 module); real lesson
  bookings in V2 are confirmed against instructor/vehicle availability.
- **External notifications are mock-only** until SMTP/WhatsApp/SMS
  credentials and a real provider implementation are configured; in-app
  notifications and reminder scheduling work. Messages on external channels
  are recorded as `mock_not_sent`, never claimed sent.
- **Exclusion constraints need `btree_gist`** (present in the Docker
  PostgreSQL image); where unavailable, transaction advisory locks provide
  the concurrency protection. Both layers are implemented.
- **The drawn signature + consent is an electronic acceptance record, not a
  certified legal e-signature.** The design allows a compliant signing
  provider to be integrated later.
- Payment status is tracked only (unpaid/partially paid/paid); no payment
  gateway in V1. Redis is provisioned but unused by V1 logic.
- Course minimum ages (16/18) are configurable seed defaults, not legal
  advice; the owner can edit them.
