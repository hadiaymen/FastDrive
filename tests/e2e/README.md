# FastDrive V1 + V2 + V3 — End-to-end tests (Playwright)

These specs drive the **real** frontend against the **real** backend and
database. They do not mock the API.

| Spec | Covers |
| --- | --- |
| `journey.spec.ts` | Spec §17 steps 1–13: login → enquiry → status → trial → trial completed → convert → learner profile → ID + address proof upload → course selection → enrollment → form generation (snapshot) → canvas signature + consent → UI **and** API/DB confirmation |
| `errors.spec.ts` | Wrong-password login error; duplicate enquiry 409 handling (link to existing + "create anyway"); invalid document type rejected by UI and API |
| `scheduling.spec.ts` | V2 §12 journey: office-staff login → scheduling dashboard → enrolled learner → availability → booking → calendar → learner profile → reschedule (old slot released) → cancel another booking + history → lesson balance → double-booking rejected 409 → notifications exist |
| `training.spec.ts` | V3 §12 journey: instructor feedback → skill assessment → recommendation → learner progress → learner view → theory practice test (backend-scored) → readiness assessment → cross-learner access rejected 403 |
| `responsive.spec.ts` | Mobile 390×844 smoke: dashboard + learners, no horizontal overflow, sidebar collapses behind the hamburger |

## Prerequisites

Backend migrated + seeded on `http://localhost:8000` and frontend running on
`http://localhost:3000` (built with `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`).
See the root `README.md` for both Docker and non-Docker bring-up.

## Run

```bash
cd tests/e2e
npm install
npx playwright install chromium   # once; skip if a Chromium is already cached
npm test
```

Overrides (env): `E2E_BASE_URL`, `E2E_API_URL`, `E2E_OWNER_EMAIL`,
`E2E_OWNER_PASSWORD`, `PW_CHROMIUM_PATH` (explicit Chromium binary).

Notes:

- Single worker, headless — memory-friendly.
- Test data uses a timestamp-derived phone number, so specs are re-runnable
  against the same database without duplicate-phone conflicts.
- Key-screen screenshots from the journey land in `screenshots/`
  (dashboard, learner profile, enrollment form, signature, mobile).
