# FastDrive V1 — Build Contract

This contract locks the shared decisions for the backend and frontend builds.
`SPEC-V1.md` (same directory) is the authoritative product specification.
Where this contract adds detail, it implements the spec; it never contradicts it.

## Locked decisions

- **Product**: FastDrive — Learner Management System for FirstGear Driving School.
- **Backend**: Python 3.12, FastAPI, SQLAlchemy 2.0 (sync), Alembic, Pydantic v2,
  PyJWT, Argon2 password hashing (`argon2-cffi`), boto3 for S3 storage.
  Runs on port **8000**. All endpoints under `/api/v1`.
- **Frontend**: Next.js 15 (App Router) + React 19 + TypeScript strict +
  Tailwind CSS 3.4 + TanStack Query v5 + Zustand v5 + React Hook Form v7 +
  Zod v3 + Axios + Lucide React. Runs on port **3000**.
  API base URL from `NEXT_PUBLIC_API_URL`, default `http://localhost:8000/api/v1`.
- **Database**: PostgreSQL is the source of truth. UUID primary keys everywhere.
  Human-readable codes are separate unique columns:
  `enquiry_code` = `ENQ-0001`, `learner_code` = `LRN-0001`,
  `trial_code` = `TRL-0001`, `enrollment_code` = `ENR-0001`
  (zero-padded sequence per entity, generated in the service layer inside the
  creation transaction; unique constraint in DB).
- **Money**: integer **paise** in the database and API (`price_paise`,
  `discount_paise`, `final_fee_paise`). Frontend formats as ₹.
  ₹3,500 = 350000 paise, ₹7,500 = 750000, ₹10,500 = 1050000, ₹700 = 70000.
- **Auth**: JWT Bearer access token. `POST /auth/login` returns
  `{access_token, token_type: "bearer", user}`. Frontend stores the token in a
  Zustand store persisted to localStorage and sends `Authorization: Bearer …`
  via an Axios interceptor. 401 responses clear the session and redirect to
  `/login`. (httpOnly-cookie hardening is documented as future work in README.)
- **JSON field naming**: `snake_case` everywhere (FastAPI/Pydantic default).
  Frontend TypeScript types mirror the API exactly.
- **List responses**: `{items: [...], total: number, page: number, page_size: number}`.
  Query params: `page` (default 1), `page_size` (default 20, max 100),
  `search`, plus endpoint-specific filters named below.
- **Errors**: FastAPI style `{detail: "message"}`; 422 for validation,
  401 unauthenticated, 403 forbidden, 404 not found, 409 conflicts
  (duplicates). Duplicate-conflict 409 body:
  `{detail: "...", existing_id: "<uuid>"}` (use a custom exception handler or
  JSONResponse so `existing_id` is a top-level field).
- **Timestamps**: `created_at`, `updated_at` (UTC ISO-8601) on every table.
- **Phone normalization**: strip spaces/dashes/parentheses; a bare 10-digit
  Indian number becomes `+91XXXXXXXXXX`; a leading `0` trunk is dropped;
  otherwise keep `+<digits>`. Validate 10–15 digits total. Duplicate detection
  compares the normalized value.
- **Age eligibility**: `course.min_age_years` is a configurable column.
  Seed defaults (school-configurable, owner-editable, documented as defaults —
  not legal advice): Two-Wheeler 16, Car Learner 18, Car + Licence 18,
  Refresher 18. If the learner's `date_of_birth` is known and age <
  `min_age_years`, enrollment creation returns 422 with a clear message.
  If DOB is unknown, enrollment is allowed (staff verify documents later).
- **Document storage**: storage abstraction with two implementations —
  `S3Storage` (boto3, presigned GET URLs, used when `S3_BUCKET` env is set)
  and `LocalStorage` (files under `LOCAL_STORAGE_DIR`, default
  `backend/storage/`, served only through the authorized download endpoint).
  DB stores metadata + `storage_key` only, never binaries.
  Allowed uploads: PDF, JPEG, PNG, WebP; max 10 MB; validate extension AND
  MIME type AND magic bytes. Download endpoint checks authorization, then
  either 307-redirects to a short-lived presigned URL (S3) or streams the
  file (local). `?disposition=inline` for preview, default `attachment`.
- **Signature**: canvas drawing captured as PNG data URL, stored via the
  storage layer as an object; `SignatureRecord` keeps metadata (learner,
  enrollment, form, document version, signer name, signing user id,
  timestamp, storage key, consent flag). Terms text is versioned
  (`TERMS_VERSION = "1.0"` constant in backend config); the generated form
  stores a JSON snapshot so the accepted version is retained forever.
- **Audit**: `AuditLog` rows written by services for create/update/status
  change/convert/enroll/document upload+verify+delete/form generate/sign/login.
  Fields: actor user id (nullable for system), action, entity type, entity id,
  summary, metadata JSON, created_at. Detail endpoints embed recent history.

## Enums (exact string values)

- `role`: `owner` | `office_staff` | `instructor` | `learner`
- `enquiry_source`: `phone` | `walk_in` | `whatsapp` | `other`
- `vehicle_type`: `car` | `two_wheeler`
- `enquiry_status`: `new` | `contacted` | `trial_requested` |
  `trial_scheduled` | `trial_completed` | `converted` | `not_interested`
- `learner_status`: `registered` | `awaiting_documents` |
  `enrollment_pending` | `active` | `on_hold` | `completed` | `cancelled`
- `trial_status`: `requested` | `scheduled` | `completed` | `cancelled` | `no_show`
- `enrollment_status`: `draft` | `pending_documents` | `pending_signature` |
  `confirmed` | `cancelled`
- `payment_status`: `unpaid` | `partially_paid` | `paid`
- `document_type`: `government_id` | `address_proof` | `photograph` | `other`
- `verification_status`: `not_uploaded` | `uploaded` | `under_review` |
  `verified` | `rejected` | `reupload_required`
- `gender`: `female` | `male` | `other` | `prefer_not_to_say`

## Roles & permissions (enforced on backend)

- `owner`: everything, including user management, course price edits, audit log.
- `office_staff`: enquiries, learners, trials, enrollments, documents
  (upload/verify/delete), forms, dashboard. No user management, no course edits.
- `instructor`: authenticated, but **no** learner-admin endpoints in V1
  (403 on enquiries/learners/trials/enrollments/documents/dashboard).
  `GET /auth/me` and `GET /courses` allowed.
- `learner`: only own records. A learner user row links to a learner profile
  via `users.learner_id`. Can `GET /learners/{own id}`, own enrollments,
  own documents (list + download), own enrollment form (view + sign).
  Everything else 403. (Learner account creation: owner/staff create a user
  with role `learner` and `learner_id` set.)

## API endpoints (all under /api/v1, Bearer JWT unless noted)

### Auth & users
- `POST /auth/login` (public) `{email, password}` → `{access_token, token_type, user}`
- `POST /auth/logout` → `{detail: "Logged out"}` (stateless; client discards token)
- `GET /auth/me` → user
- `GET /users` (owner) · `POST /users` (owner) · `PATCH /users/{id}` (owner)
  User fields: `id, email, full_name, role, is_active, learner_id, created_at, updated_at`
  (never password hash).

### Dashboard
- `GET /dashboard/stats` (owner, office_staff) →
  `{total_enquiries, new_enquiries, registered_learners, active_learners,
    pending_enrollments, pending_documents, recent_registrations: [learner…],
    recent_enquiries: [enquiry…]}`
  Definitions: registered_learners = learners with status `registered`;
  active_learners = status `active`; pending_enrollments = enrollment status
  in (draft, pending_documents, pending_signature); pending_documents =
  documents with verification_status in (uploaded, under_review,
  reupload_required). Recent lists: latest 5.

### Enquiries
- `POST /enquiries` (owner, office_staff) → 201 enquiry.
  Body: `full_name*, phone_number*, source*, interested_course_id* (uuid),
  preferred_vehicle_type*, email, date_of_birth, address, pickup_location,
  has_learner_licence (bool), preferred_contact_time, additional_requirements`.
  `registered_by_id` is taken from the JWT user, never the body.
  Duplicate rule: an existing enquiry with the same normalized phone and
  status not in (converted, not_interested) → 409 `{detail, existing_id}`
  unless `?force=true`.
- `GET /enquiries?search&status&source&course_id&page&page_size`
  (search matches name + phone).
- `GET /enquiries/{id}` → enquiry + `history` (audit entries) +
  `converted_learner` (learner summary or null) + `trials` (list).
- `PATCH /enquiries/{id}` — partial update incl. `status`.
- `POST /enquiries/{id}/convert` → 201 learner. Copies all personal data;
  sets enquiry status `converted`, links `learner.enquiry_id`; if already
  converted → 409. Body may be empty or contain overrides for learner-only
  fields (emergency contact, gender, licence number, previous experience).

Enquiry object: `id, enquiry_code, full_name, phone_number, email,
date_of_birth, address, source, interested_course_id, interested_course
({id, name} summary), preferred_vehicle_type, pickup_location,
has_learner_licence, preferred_contact_time, additional_requirements, status,
registered_by_id, registered_by_name, converted_learner_id, created_at, updated_at`.

### Learners
- `POST /learners` (owner, office_staff) → 201.
  Body: `full_name*, phone_number*, date_of_birth, gender, email, address,
  emergency_contact_name, emergency_contact_phone, preferred_vehicle_type*,
  has_learner_licence, learner_licence_number, previous_experience,
  pickup_location, special_requirements, registration_source, status,
  assigned_staff_id`.
  Duplicate rule: existing learner with same normalized phone and status not
  `cancelled` → 409 `{detail, existing_id}` unless `?force=true`.
- `GET /learners?search&status&course_id&page&page_size`
  (search matches name, phone, learner_code; course_id filters via enrollments).
- `GET /learners/{id}` → full profile: all learner fields + `age` (computed,
  nullable) + `enquiry` summary or null + `enrollments` (with course summary)
  + `documents` + `trials` + `history` (audit entries).
  Learner role: only own id.
- `PATCH /learners/{id}` (owner, office_staff).

Learner object: `id, learner_code, full_name, date_of_birth, age, gender,
phone_number, email, address, emergency_contact_name, emergency_contact_phone,
preferred_vehicle_type, has_learner_licence, learner_licence_number,
previous_experience, pickup_location, special_requirements, registration_date,
registration_source, status, assigned_staff_id, assigned_staff_name,
enquiry_id, created_at, updated_at`.

### Trials
- `POST /trials` (owner, office_staff) → 201.
  Body: `enquiry_id` (optional), `learner_id` (optional),
  `prospect_name*`, `phone_number`, `vehicle_type*`, `preferred_date` (date),
  `preferred_time` (string "HH:MM"), `pickup_location`, `status`
  (default `requested`), `staff_notes`.
  At least the prospect name is required; enquiry/learner links optional but
  validated if given. Creating a trial linked to an enquiry moves that
  enquiry to `trial_requested` (if status `new`/`contacted`) or
  `trial_scheduled` (if trial status `scheduled`) — service logic, documented.
- `GET /trials?status&date_from&date_to&search&page&page_size`
- `GET /trials/{id}` · `PATCH /trials/{id}` (incl. `status`, `feedback`,
  `learner_interest` bool).
  Marking a linked enquiry's trial `completed` sets enquiry status
  `trial_completed` (unless already converted).

Trial object: `id, trial_code, enquiry_id, learner_id, prospect_name,
phone_number, vehicle_type, preferred_date, preferred_time, pickup_location,
status, staff_notes, feedback, learner_interest, created_at, updated_at`.

### Courses
- `GET /courses` (any authenticated role) → list (not paginated; 4 rows).
- `GET /courses/{id}` · `PATCH /courses/{id}` (owner only: name, description,
  price_paise, features, min_age_years, is_active).

Course object: `id, slug, name, description, price_paise, price_display`
(e.g. "₹7,500"; Refresher "₹700 per lesson"), `billing_note` (nullable, e.g.
"per lesson"), `lessons_count, lesson_duration_minutes, features` (list of
strings), `min_age_years, is_active, sort_order, created_at, updated_at`.

Seeded courses (exact spec data):
1. slug `two-wheeler`, "Two-Wheeler", 350000 paise, 10 lessons, 30 min,
   features: ["10 riding lessons", "30 minutes per lesson", "Scooter training",
   "Road signs class"], min_age 16.
2. slug `car-learner`, "Car Learner", 750000, 20 lessons, 45 min,
   features: ["20 driving lessons", "45 minutes per lesson", "Dual-control car",
   "Home pickup", "Theory classes", "4 simulator sessions"], min_age 18.
3. slug `car-licence`, "Car + Licence", 1050000, 20 lessons, 45 min,
   features: Car Learner features + ["Licence form assistance",
   "RTO test booking assistance", "School car on test day"], min_age 18.
4. slug `refresher`, "Refresher", 70000, billing_note "per lesson",
   lessons_count null, 60 min, features: ["One-hour driving lesson",
   "Designed for existing licence holders"], min_age 18.

### Enrollments
- `POST /enrollments` (owner, office_staff) → 201.
  Body: `learner_id*, course_id*, discount_paise (default 0),
  payment_status (default unpaid), status (default draft)`.
  Server sets `course_price_paise` from the course row (snapshot),
  `final_fee_paise = course_price_paise - discount_paise` (validate
  0 ≤ discount ≤ price). Duplicate rule: same learner already has an
  enrollment in status (draft, pending_documents, pending_signature,
  confirmed) for the same course → 409. Age rule per above → 422.
- `GET /enrollments?learner_id&status&payment_status&search&page&page_size`
  (learner role: forced to own learner_id).
- `GET /enrollments/{id}` → enrollment + learner summary + course summary +
  `form` summary or null + `signature` summary or null.
- `PATCH /enrollments/{id}` (owner, office_staff): status, payment_status,
  discount_paise (recomputes final fee; not allowed once confirmed? — allow
  but audit it; simpler: allow while status != cancelled).

Enrollment object: `id, enrollment_code, learner_id, learner ({id,
learner_code, full_name, phone_number}), course_id, course ({id, name, slug}),
enrollment_date, course_price_paise, discount_paise, final_fee_paise,
payment_status, status, terms_accepted (bool), created_at, updated_at`.

### Documents
- `POST /learners/{id}/documents` (owner, office_staff) multipart:
  `file`, `document_type`. → 201 document, verification_status `uploaded`.
- `GET /learners/{id}/documents` (owner, office_staff, or the learner themself).
- `GET /documents?verification_status&document_type&search&page&page_size`
  (owner, office_staff) — for the Documents page; includes learner summary.
- `GET /documents/{id}/download?disposition=inline|attachment`
  (owner, office_staff, or owning learner).
- `PATCH /documents/{id}` (owner, office_staff): `verification_status`,
  `review_notes`.
- `POST /documents/{id}/replace` (owner, office_staff) multipart `file`:
  replaces object, resets verification_status to `uploaded`, keeps history
  via audit log.
- `DELETE /documents/{id}` (owner, office_staff) → 204; deletes object + row.

Document object: `id, learner_id, learner ({id, learner_code, full_name}),
document_type, original_filename, content_type, size_bytes, verification_status,
review_notes, uploaded_by_id, uploaded_by_name, created_at, updated_at`.
Never expose `storage_key` in API responses.

### Digital form & signature
- `POST /enrollments/{id}/form` (owner, office_staff) → 201 form.
  Generates snapshot: learner personal info, course details, fee breakdown,
  terms text + `terms_version`. If a form already exists and is unsigned,
  regenerating replaces the snapshot (version increments); if signed → 409
  (signed version is retained; corrections need a new enrollment or owner
  override — V1: 409 with clear message).
- `GET /enrollments/{id}/form` (owner, office_staff, owning learner) →
  form + signature summary or null. 404 if not generated yet.
- `POST /enrollments/{id}/sign` (owner, office_staff, owning learner)
  Body: `{signature_data_url (PNG data URL, optional), consent: true,
  signer_name*}`. Requires an existing unsigned form; at least one of
  signature image or explicit consent (consent must be true). Creates
  SignatureRecord, sets enrollment `terms_accepted=true`, and moves
  enrollment status `pending_signature → pending_documents` or `confirmed`
  (service decides: if required documents verified → confirmed, else
  pending_documents; document the rule). Signing twice → 409.

Form object: `id, enrollment_id, version, terms_version, snapshot (object),
generated_by_id, created_at, updated_at, signature (summary or null)`.
Signature summary: `id, signer_name, consent, signed_at, document_version,
signing_user_id, has_signature_image`.

### Audit
- `GET /audit-logs?entity_type&entity_id&page&page_size` (owner only).

## Environment variables

Backend (`.env.example` placeholders only):
`DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRE_MINUTES` (default 720),
`CORS_ORIGINS` (default `http://localhost:3000`), `LOCAL_STORAGE_DIR`,
`S3_ENDPOINT_URL`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`,
`S3_REGION`, `REDIS_URL` (reserved), `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD`,
`SEED_OWNER_NAME`, `ENVIRONMENT` (development|production).

Frontend: `NEXT_PUBLIC_API_URL`.

## Seed

`python -m app.seed` (idempotent): upserts the 4 courses by slug; creates the
owner user from `SEED_OWNER_*` env if absent. Local-dev defaults documented in
README: owner@firstgear.local / ChangeMe123! — clearly labelled dev-only,
overridable via env, never used in production.

## Frontend routes

- `/` → redirect to `/dashboard` (or `/login` if unauthenticated)
- `/login`
- `/dashboard` (Overview)
- `/enquiries`, `/enquiries/[id]`
- `/learners`, `/learners/[id]`
- `/trials`
- `/courses`
- `/enrollments`, `/enrollments/[id]` (detail + form + signature)
- `/documents`
- `/settings` (profile, user management for owner, course price edit for owner)

Sidebar: Overview, Enquiries, Learners, Trial Lessons, Courses, Enrollments,
Documents, Settings. Instructor/learner roles see only what they may use
(learner: own profile/enrollments/documents; instructor: courses + a clear
"no admin access in V1" notice on dashboard).

Design: clean professional admin UI, slate/navy + amber accent, white cards,
consistent status pills, Lucide icons, responsive (sidebar collapses on mobile),
accessible labels/focus states, no excessive animation. Every list page:
search + filters + pagination + loading skeleton + empty state + error state.
Every form: RHF + Zod, inline errors, submit loading state, success feedback,
409 duplicate handling with a link to the existing record and a
"create anyway" (force) option where the API supports it.
