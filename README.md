# FastDrive — Learner Management System (V1)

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

Roles (enforced on the backend): **owner**, **office_staff**, **instructor**
(no learner-admin access in V1), **learner** (own records only).

The authoritative product spec is [`SPEC-V1.md`](SPEC-V1.md); the locked
frontend/backend API contract is [`BUILD-CONTRACT.md`](BUILD-CONTRACT.md).
The V1 completion report is [`REPORT-V1.md`](REPORT-V1.md).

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
              └──► Redis (reserved for caching/jobs; not used by V1 logic)
```

- **Frontend** (`frontend/`): Next.js 15 App Router, React 19, TypeScript
  strict, Tailwind CSS, TanStack Query, Zustand, React Hook Form + Zod,
  Axios, Lucide icons. Standalone build output.
- **Backend** (`backend/`): Python 3.12, FastAPI, SQLAlchemy 2.0 (sync),
  Alembic, Pydantic v2, PyJWT, Argon2 password hashing, boto3.
- **Database**: PostgreSQL, UUID primary keys, human-readable codes
  (`ENQ-`/`LRN-`/`TRL-`/`ENR-0001`), money as integer paise, audit log for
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
| `REDIS_URL` | Reserved for caching/jobs | unused by V1 logic |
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

## V1 scope boundary & known limitations

V1 implements only the six modules above. Instructor scheduling, vehicle
allocation, lesson timetables/countdown, skill evaluation, theory exams, RTO
automation, payroll and financial analytics are later versions (spec §20) and
are deliberately not implemented.

Known limitations, honestly:

- **S3 storage is implemented** (boto3, presigned URLs, MinIO in compose) but
  the verification run exercised the **local filesystem fallback**; no live
  S3/MinIO bucket was tested in that environment.
- **Docker files are provided and reviewed** (compose + both Dockerfiles) but
  were **not executed** on the build VM, which has no Docker. The same stack
  was verified running natively (embedded PostgreSQL + uvicorn + Next.js).
- **JWT is stored in browser localStorage** (Zustand persist). httpOnly-cookie
  hardening is future work; keep token lifetime and XSS hygiene in mind.
- **Trial slots are requested/preferred times**, not confirmed against
  instructor or vehicle availability — that engine is V2. The UI says so.
- **The drawn signature + consent is an electronic acceptance record, not a
  certified legal e-signature.** The design allows a compliant signing
  provider to be integrated later.
- Payment status is tracked only (unpaid/partially paid/paid); no payment
  gateway in V1. Redis is provisioned but unused by V1 logic.
- Course minimum ages (16/18) are configurable seed defaults, not legal
  advice; the owner can edit them.
