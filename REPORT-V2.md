# FastDrive V2 — Scheduling Management System: completion report

Spec: [`SPEC-V2.md`](SPEC-V2.md) (verbatim). Contract:
[`BUILD-CONTRACT-V2.md`](BUILD-CONTRACT-V2.md). V2 is integrated into the V1
app (same Next.js frontend, FastAPI backend, PostgreSQL, JWT/RBAC); no V1
module was rewritten.

## 1. Features implemented

- **Instructors & availability** — CRUD/deactivate, vehicle-type
  qualifications, gender (staff-only visibility), weekly working days/hours,
  recurring/date-specific breaks, leave with approval status, instructor
  schedule, available-for-slot lookup, overlap prevention.
- **Vehicles** — CRUD, car/two-wheeler type, registration/model/transmission,
  assigned instructor, statuses (available / booked-derived / under
  maintenance / out of service / inactive), vehicle schedule, overlap and
  unavailable-vehicle prevention, course-type matching. Seeded sample fleet:
  12 `SAMPLE-CAR-*` + 6 `SAMPLE-SCOOTER-*` placeholders, plus 6 labelled
  "Sample Instructor" records (Mon–Sat 07:00–19:00, 13:00–14:00 break).
  Seed is create-if-absent: owner edits/deactivations survive re-seeding.
- **Central calendar (FullCalendar 6.1.22)** — day/week/month/list views in
  Asia/Kolkata, instructor/vehicle/course/status filters, learner search,
  all/instructor-wise/vehicle-wise view modes, click-slot-to-book,
  click-booking detail, status legend/colors, live refresh via WebSocket.
- **Booking workflow** — auto code (`BKG-0001`), learner → confirmed
  enrollment → course duration/allowance/vehicle type from DB, availability
  with per-resource reasons, alternative slots, revalidation inside the
  booking transaction, pickup/instructions, statuses
  scheduled/confirmed/completed/cancelled/rescheduled/no-show.
- **Double-booking prevention** — backend-enforced for learner, instructor
  and vehicle overlaps, breaks, approved leave, working hours, vehicle
  status/type, instructor qualification. Database-level protection: (1)
  PostgreSQL exclusion constraints (`tstzrange` + `btree_gist`) over active
  statuses where the extension is available, installed via DO/exception
  blocks so migration succeeds elsewhere; (2) transaction advisory locks in
  deterministic resource order with in-transaction revalidation — concurrent
  attempts yield exactly one success, the rest get 409 naming the resource.
  No Redis pretense: Redis is not deployed on the free tier and is not used.
- **Learner preferences** — preferred days/time ranges, pickup, preferred
  instructor gender including woman-instructor requests (never silently
  substituted: availability warns with alternatives; booking with a mismatch
  requires explicit staff override + reason, audited), special notes.
  Sensitive fields are staff-only.
- **Lesson counters** — per enrollment: total/completed/upcoming/remaining/
  cancelled/late-cancelled/no-show/used/extra, derived from booking +
  lesson-usage records. Booking reserves allowance without counting as used;
  completion/late-cancellation/no-show record usage exactly once; reschedule
  never double-counts; extra lessons tracked separately.
- **Cancellation/rescheduling** — configurable policy (default: cancelling
  <3h before counts as used; ≥3h does not; no-show policy configurable),
  reason/timestamp/cancelled-by/counts-as-used recorded, learner/instructor
  cancellation = request only (staff notified), reschedule rechecks all
  availability, preserves history, releases old slot, notifies.
- **Extra lessons** — beyond allowance or explicit, price recorded (explicit
  > course extra price > Refresher course price ₹700), owner-configurable
  course extra-lesson pricing, billing/payment reference stored for V6.
- **Notifications** — booking created/confirmed/rescheduled/cancelled +
  reminders (configurable, defaults 24h/2h), APScheduler in-process
  background jobs, in-app delivery real, email/WhatsApp/SMS behind a provider
  interface with a mock provider ending `mock_not_sent` (never claimed
  sent), dedupe keys, failure records, retry, editable templates.
- **Real-time updates** — authenticated FastAPI WebSocket
  `/api/v1/ws/schedule`, role-filtered `booking_changed` events, frontend
  reconnect with backoff + authoritative REST refetch.
- **RBAC** — owner/office staff full scheduling; instructor assigned lessons
  only (complete/no-show/cancellation-request, own leave requests); learner
  own schedule/balance/notifications + cancellation request only. Enforced
  on the backend, ID-tamper safe.
- **Timezone** — UTC storage, Asia/Kolkata operation/display
  (`SCHOOL_TIMEZONE`), recurring availability as weekday + local hours.

## 2. Incomplete / blocked items

- **External notification delivery** (email/WhatsApp/SMS): implemented as
  provider interface + mock; **blocked by missing configuration** — needs
  real credentials and a provider implementation. In-app notifications and
  reminder scheduling work.
- **GitHub Actions CI**: not added — the GitHub connector token cannot write
  workflow files (no workflow scope, proven on PETRO). Tests are documented
  and runnable locally.
- **Docker execution**: compose/Dockerfiles updated and reviewed but not
  executed on the build VM (no Docker); the same stack was verified natively
  (embedded PostgreSQL + uvicorn + Next.js production build).
- Everything else in spec §5/§6/§9 is implemented; see checklist §10.

## 3. Database tables created/modified

Migration `0002_v2_scheduling` (from V1 `0001_initial`), verified fresh,
V1-state upgrade with backfill, downgrade, and re-upgrade:

- Modified: `courses` + `vehicle_type` (backfilled; two-wheeler →
  `two_wheeler`), + `extra_lesson_price_paise` (backfilled
  35000/50000/50000/70000 by slug).
- New (13): `instructors`, `instructor_availability`, `instructor_breaks`
  (weekday XOR date check), `instructor_leave`, `vehicles`, `bookings`,
  `booking_history`, `learner_scheduling_preferences`, `lesson_usage`
  (unique per booking), `extra_lessons`, `notifications` (unique dedupe
  key), `notification_templates` (unique key+channel),
  `scheduling_settings`. UUID PKs, FKs, indexes, unique human codes
  (`INS-`/`VEH-`/`BKG-`/`EXT-`), timestamps, audit logs.
- Exclusion constraints `ex_bookings_{learner,instructor,vehicle}_no_overlap`
  where `btree_gist` is available (verified installed + rejecting raw
  overlapping inserts on PostgreSQL 16; the pgserver test build lacks the
  extension, where advisory locks are the active protection).

## 4. API endpoints added (all `/api/v1`, Bearer JWT)

- Instructors: `GET|POST /instructors`, `GET|PATCH /instructors/{id}`,
  `GET|PUT /instructors/{id}/availability`,
  `POST /instructors/{id}/breaks`, `DELETE /instructors/{id}/breaks/{id}`,
  `GET|POST /instructors/{id}/leave`, `PATCH /instructors/{id}/leave/{id}`,
  `GET /instructors/{id}/schedule`
- Vehicles: `GET|POST /vehicles`, `GET|PATCH /vehicles/{id}`,
  `PATCH /vehicles/{id}/status`, `GET /vehicles/{id}/schedule`
- Bookings: `GET|POST /bookings`, `GET|PATCH /bookings/{id}`,
  `POST /bookings/{id}/cancel|reschedule|complete|no-show`,
  `GET /bookings/{id}/history`
- Availability: `GET /availability`, `/availability/instructors`,
  `/availability/vehicles`, `/availability/slots`
- Learner scheduling: `GET /learners/{id}/schedule|lessons|lesson-balance`,
  `GET|PUT /learners/{id}/preferences`
- Lessons: `GET /lessons`, `POST /lessons/{booking_id}/complete|no-show`
- Dashboard/settings: `GET /scheduling/dashboard`,
  `GET|PATCH /scheduling/settings` (PATCH owner-only)
- Notifications: `GET /notifications`, `PATCH /notifications/{id}`,
  `POST /notifications/{id}/retry`, `GET|PUT /notification-templates`
- WebSocket: `/api/v1/ws/schedule?token=…`

## 5. Frontend pages/components

Pages: `/scheduling` (dashboard cards + FullCalendar + filters + booking
form/detail dialogs), `/instructors`, `/vehicles`, `/notifications`
(+ template editor), learner-profile Scheduling section, Settings
scheduling-policy card, course edit vehicle-type/extra-price fields,
role-aware sidebar. Components under `src/features/scheduling/`
(calendar, booking form/detail/table, instructor form/detail, vehicle form,
learner scheduling, settings), services/hooks/types/schemas/utils for
scheduling, WebSocket hook with reconnect.

## 6. Tests executed (real results)

- **Backend pytest: 66 passed** (36 V1 + 30 V2) against real embedded
  PostgreSQL with Alembic migrations: instructor/vehicle CRUD + privacy,
  booking happy path, all overlap types, break/leave/hours/qualification/
  type rejection, gender preference + override, extra/Refresher pricing,
  allowance exhaustion, early/late/request cancellation, complete/no-show/
  reschedule counters, availability/slots, RBAC scoping + ID-tamper,
  dashboard/settings, **concurrent booking race (4 threads → one 201, three
  409, exactly one booking)**, exclusion constraints, notifications
  (dedupe/mock/retry/templates/configurable reminders), WebSocket auth +
  per-learner filtering, migration upgrade/downgrade.
- **Frontend Vitest: 52 passed** (27 V1 + 25 V2): calendar rendering/views/
  filters/search/view-modes, slot/event clicks, booking form availability/
  preference-override/validation/conflict, detail actions per role,
  reschedule/cancel, instructors/vehicles pages, learner section +
  staff-only fields, notifications/templates, role visibility, responsive,
  WebSocket connect/invalidate/reconnect. Typecheck clean, lint clean,
  production build succeeds (17 routes).
- **Playwright E2E: 6 passed** against the real local stack: V1 journey,
  V1 error cases (3), responsive smoke, and the V2 §12 scheduling journey
  (office-staff login → dashboard → enrolled learner → availability →
  booking → calendar → learner profile → reschedule with old slot released
  → cancel another booking + history → balance/usage → double-booking 409
  → notifications exist).

## 7. Bugs discovered and fixed

- Scheduling page requested `page_size=500`; backend caps at 200 → calendar
  query 422'd and rendered empty. Fixed to 200 (found by E2E).
- Frontend/backend contract mismatches fixed in integration:
  preference-override field names (`override_preference`/`override_reason`),
  notification-template payload shape (`{items:[…]}` with
  `subject_template`/`body_template`), mark-read action (`read`),
  notification `scheduled_for`/`failure_reason` aliases.
- FullCalendar v7/v6 package incompatibility — pinned coherent v6.1.22 set
  (+ luxon3 for named-timezone rendering).
- Instructor/vehicle view-mode event titles were swapped; 409 `resource`
  now surfaced in frontend errors.

## 8. Environment variables (new in V2)

`SCHOOL_TIMEZONE=Asia/Kolkata`, `SCHEDULER_ENABLED=true`,
`NOTIFICATION_POLL_SECONDS=60`, `NOTIFICATION_PROVIDER=mock`, placeholders
`SMTP_HOST/SMTP_PORT/SMTP_USERNAME/SMTP_PASSWORD/SMTP_FROM_ADDRESS`,
`WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `SMS_API_KEY`,
`SMS_SENDER_ID`. See `.env.example` / `backend/.env.example`. No real
secrets committed.

## 9. Run commands

```bash
cp .env.example .env && docker compose up --build
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.seed
# frontend http://localhost:3000  API docs http://localhost:8000/docs
```

Without Docker: PostgreSQL + `cd backend && .venv/bin/alembic upgrade head &&
.venv/bin/python -m app.seed && .venv/bin/uvicorn app.main:app --port 8000`,
then `cd frontend && npm install && npm run build && npm start`
(`NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`).

## 10. Acceptance checklist (spec §13)

Status key: **IT** = implemented and tested, **INT** = implemented not
fully tested, **NI** = not implemented, **BMC** = blocked by missing
configuration.

- Instructor management (list/add/edit/days/hours/breaks/leave/schedule/
  no double-booking): **IT**
- Vehicle management (list/add/edit/type/availability/maintenance/schedule/
  no double-booking): **IT**
- Calendar (day/week/month/instructor-wise/vehicle-wise/learner schedule/
  filters/search/detail/live updates): **IT**
- Lesson booking (create/learner/course/duration/instructor/vehicle/pickup/
  instructions/confirm/edit/history): **IT**
- Scheduling preferences (days/times/pickup/woman instructor/alternatives/
  privacy): **IT**
- Conflict prevention (learner/instructor/vehicle overlap, break, leave,
  working hours, vehicle status, concurrency, DB-level): **IT**
- Cancellation/rescheduling (cancel/reason/3h policy/no-show/reschedule/
  history/release/reserve): **IT**
- Lesson tracking (allowance/completed/upcoming/remaining/cancelled/
  no-show/extra/Refresher pricing): **IT**
- Notifications (confirmation/reminder/cancellation/rescheduling/history/
  retry/no duplicates): **IT** for in-app + scheduling; external channel
  delivery **BMC** (mock provider, labelled not sent)
- Technical quality (V1 intact, migrations, API validation, auth, RBAC,
  WebSocket, backend/frontend/E2E tests, no critical console/backend
  errors): **IT**; Docker setup **INT** (files reviewed, not executed —
  no Docker on build VM)

## 11. Deployment (live, verified 19 Dec 2026)

- **Frontend:** https://fastdrive-firstgear.vercel.app — Vercel project
  `fastdrive-firstgear`, production deployment
  `dpl_D14V3PnnyAm8wZXkHtU645s9T7uJ`, READY, aliases include the production
  domain. `NEXT_PUBLIC_API_URL=https://fastdrive-backend.onrender.com/api/v1`
  set as a plain project env var. Deployed from uploaded source files
  (82 files, `package-lock.json` omitted due to connector argument limits;
  dependency ranges resolved by Vercel). Not Git-linked: pushes do not
  auto-deploy the frontend.
- **Backend:** https://fastdrive-backend.onrender.com — Render free service
  `fastdrive-backend`, deploy `dep-dcj5pamk1f9s73a6alog` of commit
  `3f6b7d89d10215c4dcb81ee6e6e2ff66fe841d1f`, status live. Start command ran
  Alembic migration + seed. `/health` 200; OpenAPI exposes 62 paths
  (35 scheduling-related).
- **GitHub:** https://github.com/hadiaymen/FastDrive `main` at
  `3f6b7d89` (V2 feature push, 200 files, secret-scan clean — only
  documented local placeholders matched).
- **Database:** fresh full backup before migration:
  `petro-db-backup-2026-12-19-pre-fastdrive-v2.sql` (2.9 MB, 37 tables:
  PETRO 19 + QUBRO 7 + FastDrive 11). After migration: FastDrive schema
  24 tables, Alembic `0002_v2_scheduling`, `btree_gist` 1.8 present and all
  three exclusion constraints installed
  (`ex_bookings_{learner,instructor,vehicle}_no_overlap`), seed created
  6 sample instructors + 18 sample vehicles. PETRO `public` still 19
  tables, QUBRO `qubro` still 7; PETRO health + public config 200, QUBRO
  health `db: ok` — both unharmed.
- **Live verification:** owner login OK; scheduling dashboard returned real
  counts (6 available instructors, 18 available vehicles); settings show
  Asia/Kolkata, 3h cancellation threshold, reminders [24h, 2h], external
  notifications disabled. Created a clearly-labelled live test learner
  (`V2 LIVE TEST Learner …`, LRN-0001) + confirmed Car Learner enrollment
  (ENR-0001) + booking BKG-0001 (45 min); lesson balance 20 total /
  1 upcoming / 19 remaining; double-booking attempt rejected live with
  409 naming resource `learner`; 9 notification records created
  (in-app pending/scheduled + WhatsApp/SMS scheduled mock records);
  booking then cancelled for cleanup (early cancellation, balance back to
  20 remaining, 1 cancelled, 0 used). The labelled test learner/enrollment
  remain visible for inspection (no delete API). CORS preflight from the
  Vercel origin passes for PATCH/DELETE/POST. WebSocket upgrade to
  `/api/v1/ws/schedule` succeeds live (101 + connected frame; a Python
  websockets client timed out through the sandbox egress proxy, curl
  upgrade confirmed the endpoint). Frontend routes `/`, `/login`,
  `/scheduling`, `/instructors`, `/vehicles`, `/notifications` all 200;
  scheduling chunks contain FullCalendar + booking UI and the production
  API URL.
- **Caveats:** free-tier backend cold starts (~60–90s); petro-db suspended
  3 Jan 2027 (FastDrive/PETRO/QUBRO need a move decision before then);
  document uploads ephemeral until S3 is configured; change the documented
  dev-default owner password; rotate the petro-db password (appeared in
  Render deploy logs during V1) coordinated across PETRO/QUBRO/FastDrive.
