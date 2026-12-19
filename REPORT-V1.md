# FastDrive V1 — Completion Report (spec §23)

Learner Management System for FirstGear Driving School. Spec: `SPEC-V1.md`.
Locked API contract: `BUILD-CONTRACT.md`. This report records what was built,
how it was verified end to end against a live stack, and what remains limited.

## 1. Implemented features

All six V1 modules, connected as one system (no mock data, no dead buttons):

- **V1.1 Enquiries** — create/edit/search (name, phone)/filter
  (status, source, course)/status workflow (new → contacted → trial
  requested/scheduled/completed → converted / not interested), duplicate-phone
  detection (409 + `existing_id`, "create anyway" force option), history,
  conversion to learner reusing all personal data; original enquiry retained.
- **V1.2 Learner profiles** — unique `LRN-0001` codes, personal/driving/
  administrative sections, age from DOB, search (name/phone/code), status and
  course filters, duplicate prevention, linked enquiry, documents,
  enrollments, trial history (including pre-conversion enquiry trials) and
  audit history on one profile page.
- **V1.3 Trial lessons** — request with preferred date/time, statuses
  (requested/scheduled/completed/cancelled/no show), staff notes, feedback,
  learner interest; trial creation/completion propagates enquiry status.
  Explicitly *not* confirmed against instructor/vehicle availability (V2).
- **V1.4 Courses & enrollment** — four seeded courses priced in the database
  (Two-Wheeler ₹3,500; Car Learner ₹7,500; Car + Licence ₹10,500; Refresher
  ₹700/lesson), fee breakdown from DB price, discount, price snapshot at
  enrollment, duplicate-active-enrollment guard, configurable minimum-age
  eligibility, payment-status tracking, enrollment history.
- **V1.5 Documents** — government ID / address proof / photograph / other;
  PDF/JPEG/PNG/WebP, ≤10 MB, extension + MIME + magic-byte validation;
  verification workflow (uploaded → under review → verified / rejected /
  re-upload required), replace, delete, authorized preview/download only
  (owner/staff or the owning learner). Binaries in object/local storage,
  metadata only in PostgreSQL.
- **V1.6 Digital forms & signatures** — generated enrollment form storing a
  JSON snapshot (learner info, course details, fee breakdown, terms text +
  version `1.0`); regeneration while unsigned bumps form version; signing
  captures a canvas PNG signature + explicit consent + signer name +
  timestamp; signed form can never be regenerated (409); enrollment moves to
  `confirmed` when required documents are verified, else
  `pending_documents`.
- **Cross-cutting** — JWT auth with Argon2 hashing; backend-enforced RBAC
  (owner / office_staff / instructor / learner-own-records-only); dashboard
  statistics computed from real records; audit log written for
  create/update/status/convert/enroll/document/form/sign/login actions;
  phone normalization (`+91…`) with duplicate comparison on the normalized
  value; pagination, search and filtering on list endpoints; consistent
  `{detail}` errors (409s carry `existing_id`); responsive UI with loading,
  empty and error states on every list page.

## 2. Frontend architecture

Next.js 15 (App Router) + React 19 + TypeScript strict + Tailwind CSS 3.4,
standalone build output, port 3000.

- Routes: `/login`, `/dashboard`, `/enquiries[/id]`, `/learners[/id]`,
  `/trials`, `/courses`, `/enrollments[/id]`, `/documents`, `/settings`;
  `/` redirects by auth state. Sidebar: Overview, Enquiries, Learners, Trial
  Lessons, Courses, Enrollments, Documents, Settings (role-filtered;
  collapses off-canvas on mobile).
- Server state: TanStack Query v5. UI/auth state: Zustand v5 (JWT persisted
  to localStorage; Axios interceptor attaches `Authorization: Bearer …`,
  401 clears the session and redirects to `/login`).
- Forms: React Hook Form v7 + Zod v3, inline errors, submit loading states,
  409 duplicate banners linking to the existing record.
- Structure: `src/app` (routes), `src/components` (layout/forms/tables/
  dialogs/ui), `src/features` (domain components incl. signature canvas and
  document upload), `src/services` (Axios clients mirroring the contract,
  snake_case types), `src/hooks`, `src/stores`, `src/schemas`, `src/types`,
  `src/utils` (paise→₹ formatting, phone/date formatting, API errors).
- API base URL from `NEXT_PUBLIC_API_URL` (build-time), default
  `http://localhost:8000/api/v1`. Course prices are never hardcoded in the UI.

## 3. Backend architecture

Python 3.12 modular monolith: FastAPI + SQLAlchemy 2.0 (sync) + Alembic +
Pydantic v2 + PyJWT + Argon2 (`argon2-cffi`) + boto3, port 8000, all
endpoints under `/api/v1`, OpenAPI at `/docs`.

- `app/api/routes/` — HTTP layer, one module per domain (auth, dashboard,
  enquiries, learners, trials, courses, enrollments, documents, signatures,
  audit). Permissions enforced here via dependencies.
- `app/services/` — business rules (duplicate checks, conversion, trial →
  enquiry status propagation, enrollment price snapshot/age rule, document
  validation, form snapshot/signing rules, dashboard stats).
- `app/repositories/` — database queries (enquiry/learner).
- `app/models/` — SQLAlchemy models; `app/schemas/` — Pydantic validation;
  `app/core/` — config (env-driven), security, database, dependencies;
  `app/storage/` — `S3Storage` (boto3 presigned URLs, used when `S3_BUCKET`
  is set) and `LocalStorage` fallback served through the authorized download
  endpoint; `app/seed.py` — idempotent seed (4 courses by slug + owner).
- Human-readable codes (`ENQ-`/`LRN-`/`TRL-`/`ENR-0001`) generated in the
  service layer inside the creation transaction, unique in DB. Money is
  integer paise end to end.

## 4. Database tables and relationships

PostgreSQL, UUID primary keys, `created_at`/`updated_at` on every table,
schema created only by Alembic migrations (`0001_initial`).

| Table | Purpose / key relationships |
| --- | --- |
| `users` | Login accounts; role enum; `learner_id` FK links a learner-role user to its profile |
| `enquiries` | Prospects; FK to interested `courses`, registering `users`; `converted_learner_id` after conversion |
| `learners` | Central profile; FK to source `enquiries` (nullable), assigned staff `users` |
| `trial_lessons` | FK to `enquiries` and/or `learners` (both nullable, validated if given) |
| `courses` | Seeded catalogue; slug unique; price paise, features JSON, `min_age_years` |
| `enrollments` | FK to `learners` + `courses`; price/discount/final-fee snapshot, statuses, `terms_accepted` |
| `learner_documents` | FK to `learners`; metadata + `storage_key` only, verification status, uploader FK |
| `enrollment_forms` | One per enrollment (FK); version, terms version, JSON snapshot, generator FK |
| `signature_records` | FK to enrollment, form, learner, signing user; consent, signer name, timestamp, signature `storage_key` |
| `audit_logs` | Actor FK (nullable), action, entity type/id, summary, metadata JSON |

One enquiry converts to at most one learner; a learner has many trials,
enrollments and documents over time; an enrollment belongs to one learner and
one course and has at most one (signed) form.

## 5. API endpoint list

39 operations across 26 paths (plus `GET /health`), all under `/api/v1`
except health; Bearer JWT unless noted. Full contract in `BUILD-CONTRACT.md`,
live OpenAPI at `http://localhost:8000/docs`.

```
POST   /auth/login (public)          POST /auth/logout        GET /auth/me
GET    /users (owner)                POST /users (owner)      PATCH /users/{id} (owner)
GET    /dashboard/stats
POST   /enquiries                    GET  /enquiries          GET|PATCH /enquiries/{id}
POST   /enquiries/{id}/convert
POST   /learners                     GET  /learners           GET|PATCH /learners/{id}
POST   /trials                       GET  /trials             GET|PATCH /trials/{id}
GET    /courses                      GET  /courses/{id}       PATCH /courses/{id} (owner)
POST   /enrollments                  GET  /enrollments        GET|PATCH /enrollments/{id}
POST   /learners/{id}/documents      GET  /learners/{id}/documents
GET    /documents                    GET  /documents/{id}/download
PATCH  /documents/{id}               DELETE /documents/{id}   POST /documents/{id}/replace
POST   /enrollments/{id}/form        GET  /enrollments/{id}/form
POST   /enrollments/{id}/sign
GET    /audit-logs (owner)
```

## 6. Test results (real numbers, verification run 19 Dec 2026)

The full stack was brought up natively on the build VM: embedded PostgreSQL
(`pgserver`, persistent data dir), `alembic upgrade head` from an empty
database, `python -m app.seed` run twice (idempotent), single-worker uvicorn
on :8000 with local document storage, production Next.js build
(`NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`) on :3000. Verified by
curl: `GET /health` → `{"status":"ok"}`, owner login → JWT, `GET /courses` →
the 4 seeded courses, `GET /dashboard/stats` → real counts.

| Suite | Result |
| --- | --- |
| Backend pytest (real embedded PostgreSQL, Alembic schema, no DB mocks) | **36 passed** |
| Frontend Vitest (3 files: utils, pages, components) | **27 passed** |
| Frontend `tsc --noEmit` (strict) | clean |
| Frontend ESLint | clean |
| Frontend production build (`next build`, standalone) | success, 13 routes |
| Playwright E2E (headless Chromium, 1 worker, real FE+BE+DB) | **5 passed** |

Playwright coverage (`tests/e2e/`):

- `journey.spec.ts` — spec §17 steps 1–13 as one journey: staff login →
  create enquiry → update status (contacted) → schedule trial → mark trial
  completed (enquiry follows to trial-completed) → convert to learner →
  learner profile (enquiry data reused) → upload ID proof (PNG) + address
  proof (PDF) → select Car Learner (fee breakdown ₹7,500 from DB) → create
  enrollment → generate form (snapshot learner/course/fee/terms rendered) →
  draw signature on canvas + consent → sign → confirm via UI ("Form signed",
  signature image captured) **and** via API (learner/enquiry converted,
  2 documents, completed trial in profile history, enrollment
  `terms_accepted=true`, status `pending_documents` because documents were
  uploaded but not yet verified, snapshot contents, signature record).
- `errors.spec.ts` — wrong-password login shows "Invalid email or password."
  and stays on `/login`; duplicate enquiry shows 409 handling with a link to
  the existing enquiry and a "Create anyway" option; invalid document type
  (`.txt`) rejected by both the UI validation and the API.
- `responsive.spec.ts` — 390×844 mobile smoke on dashboard + learners: no
  horizontal page overflow, sidebar off-canvas until the hamburger is
  tapped, navigation then works.

Key-screen screenshots were captured during the journey
(`tests/e2e/screenshots/`: dashboard, learner profile, enrollment form,
signature, mobile enquiries; ~556 KB total, kept out of git as regenerable
evidence).

### Integration bugs found by E2E and fixed at the root

1. **Enrollment-form fee snapshot not rendered from the snapshot** — backend
   stores the fee breakdown under `snapshot.enrollment`
   (`course_price_paise`/`discount_paise`/`final_fee_paise`); the frontend
   only looked for `fee`/`fee_breakdown`/`fees` and silently fell back to
   live enrollment values. Frontend now reads `snapshot.enrollment` first
   (contract shape; learner/course/`terms_text` keys already matched).
2. **Python enum repr leaking into audit history UI** — summaries read
   `EnquiryStatus.contacted -> trial_scheduled`. Root cause: `(str, Enum)`
   f-string formatting. All enums are now `enum.StrEnum`, so summaries render
   plain values everywhere.
3. **Learner profile missing pre-conversion trial history** — profile trials
   only included trials linked directly to the learner, so the trial done as
   an enquiry vanished after conversion. `list_learner_trials` now unions
   learner-linked and source-enquiry trials (spec §5/§6).
4. **Mobile horizontal overflow on the dashboard** (658 px wide at a 390 px
   viewport) — grid cards would not shrink below the recent-registrations
   table's min-content. `Card` now carries `min-w-0` and the `DataTable`
   scroll wrapper `min-w-0 max-w-full`; tables scroll inside their card.

After the fixes: backend pytest 36/36, frontend Vitest 27/27, `tsc` + lint
clean, production build clean, Playwright 5/5 — all re-run, numbers above.

## 7. Local execution instructions

Docker (frontend + backend + PostgreSQL + Redis + MinIO):

```bash
cp .env.example .env
docker compose up --build
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.seed
# Frontend http://localhost:3000 · API docs http://localhost:8000/docs
```

Without Docker: PostgreSQL + backend venv (`pip install -r requirements.txt`,
set `DATABASE_URL`/`JWT_SECRET`, `alembic upgrade head`,
`python -m app.seed`, `uvicorn app.main:app --port 8000`) + frontend
(`npm install`, `npm run dev` or `npm run build && npm start`).
Full instructions, environment-variable table and testing commands are in
`README.md`. Dev-only seed login: `owner@firstgear.local` / `ChangeMe123!`
(override via `SEED_OWNER_*`; never use in production).

## 8. Remaining limitations

- **S3 storage implemented but not exercised live** — boto3 `S3Storage` with
  presigned URLs and MinIO wiring in compose; the verification run used the
  local filesystem fallback (no S3/MinIO available on the build VM).
- **Docker setup not executed** — compose file and both Dockerfiles are
  provided and reviewed, but the build VM has no Docker; the identical stack
  was verified running natively instead.
- **JWT in localStorage** — httpOnly-cookie hardening is future work.
- **Trial slots are requested/preferred times**, not confirmed against
  instructor/vehicle availability until V2 (UI states this).
- **Signature is an electronic acceptance record** (drawn PNG + explicit
  consent + retained snapshot), not a certified legal e-signature; a
  compliant provider can be integrated later.
- Payment gateway, instructor scheduling, vehicle allocation, lesson
  timetable, skill evaluation, theory exams, RTO automation, payroll and
  financial analytics are out of V1 scope (spec §20). Redis is provisioned
  but unused by V1 logic. Course minimum ages are configurable defaults, not
  legal advice.

## 9. V1 completion checklist (spec §22)

- [x] Enquiry registration
- [x] Enquiry search and filtering
- [x] Enquiry status management
- [x] Enquiry conversion
- [x] Learner profile creation
- [x] Unique learner IDs
- [x] Learner search and filtering
- [x] Trial lesson registration
- [x] Trial status management
- [x] Four predefined courses
- [x] Course selection
- [x] Enrollment creation
- [x] Enrollment history
- [x] ID document upload
- [x] Address proof upload
- [x] Learner photo upload
- [x] Document verification
- [x] Secure document access
- [x] Digital enrollment form
- [x] Electronic signature or consent
- [x] Role-based access
- [x] Database integration
- [x] API validation
- [x] Audit logs
- [x] Responsive UI
- [x] Backend tests (36 pytest)
- [x] Frontend tests (27 Vitest)
- [x] End-to-end tests (5 Playwright, incl. §17 journey + error cases + mobile)
- [x] Docker local setup (compose/Dockerfiles provided and reviewed; not executed — no Docker on the build VM; same stack verified natively)
- [x] Documentation (README.md, this report, SPEC-V1.md, BUILD-CONTRACT.md)

## Deployment addendum — 19 Dec 2026

FastDrive V1 is deployed live for review:

- **Frontend:** https://fastdrive-firstgear.vercel.app (Vercel project
  `fastdrive-firstgear`, Next.js, production). `fastdrive.vercel.app` was
  already taken by an unrelated site, so the user chose this domain.
  The frontend is not Git-linked (Vercel GitHub integration is not installed
  for this repo); source files were uploaded and built server-side, and
  `package-lock.json` could not be uploaded through the connector's argument
  size limit, so Vercel resolved dependencies from `package.json` ranges.
  Future frontend changes need a manual redeploy.
- **Backend:** https://fastdrive-backend.onrender.com (Render free web
  service `fastdrive-backend`, Singapore, Python 3.12.7 pinned via
  `PYTHON_VERSION` because the pinned pydantic-core has no Python 3.14
  wheel). Start command runs Alembic migrations + seed, then uvicorn.
  Render auto-deploy does not fire for this repo (no GitHub webhook), so
  backend updates need a manual deploy trigger after pushing.
- **Database:** separate `fastdrive` schema inside the existing free
  petro-db Postgres (PETRO `public` and QUBRO `qubro` schemas untouched;
  verified 19 / 7 tables respectively, FastDrive 11 tables incl. Alembic
  version table). Schema isolation uses `PGOPTIONS=-csearch_path=fastdrive`.
  **petro-db is suspended 3 Jan 2027** — FastDrive's backend stops then
  unless the database is moved or upgraded before.
- **Fix during deployment:** commit `a3ade740` — `.gitignore`'s bare
  `storage/` pattern had excluded the `backend/app/storage/` package from
  GitHub, so the backend crashed on boot in production. Pattern anchored;
  package pushed.
- **Verified live:** frontend 200 with correct title; backend `/health`
  200, OpenAPI 26 paths; owner login, `/auth/me`, dashboard stats and the
  4 seeded courses (₹3,500 / ₹7,500 / ₹10,500 / ₹700) all returned real
  data; CORS preflight (PATCH) from the Vercel origin passes; a test
  enquiry was created (201), read back, then removed from the database.
  PETRO and QUBRO health checks passed after wiring.
- **Caveats:** free-tier cold starts (~60–90 s wake); document uploads use
  local storage on Render (ephemeral — lost on restart/redeploy) until S3
  credentials are configured; the seeded owner password is the documented
  dev default and must be changed before real use.
