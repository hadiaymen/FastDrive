# FastDrive V3 Build Contract — Training Management & Learner Progress

Authoritative shared contract for backend + frontend builders. Spec: `SPEC-V3.md`.
Existing conventions (V1/V2) apply: snake_case JSON, list envelope
`{items,total,page,page_size}`, errors `{detail}` (+409 extras), money paise,
UUID ids, UTC timestamps ISO-8601, Asia/Kolkata display, JWT Bearer auth,
roles `owner|office_staff|instructor|learner` + NEW `guardian`.

## Access model (backend-enforced everywhere)

- `can_view_learner(user, learner_id)`: owner/office_staff → yes; learner →
  `user.learner_id == learner_id`; instructor → an Instructor row with
  `user_id == user.id` exists AND has ≥1 booking (any status except
  cancelled/no_show? include scheduled/confirmed/completed) for that learner;
  guardian → approved GuardianAccess link exists.
- Denied learner-scoped access → 403 `{detail}` (never leak existence beyond
  what V1/V2 already do; follow existing pattern in bookings/learners routes).
- Instructor identity resolution: `instructors.user_id == user.id`. An
  instructor user with no linked Instructor row sees empty lists, 403 on writes.
- Feedback `instructor_private_notes` is stripped from learner/guardian payloads.

## New enums

- Role += `guardian` (migration must update the VARCHAR check constraint).
- LessonOutcome: `excellent|good|satisfactory|needs_improvement|unsatisfactory`
- FeedbackRecommendation: `continue_planned|repeat_skill|practise_specific|additional_practice|review_theory|consider_readiness`
- ReportStatus: `draft|submitted`
- RecommendationPriority: `low|medium|high`
- RecommendationReviewStatus: `pending|reviewed|completed`
- DifficultyLevel: `beginner|intermediate|advanced`
- AttemptStatus: `in_progress|submitted|expired`
- TestResultStatus: `passed|failed` (null until submitted)
- ReadinessStatus: `not_evaluated|training_in_progress|needs_more_practice|almost_ready|recommended_for_test`
- GuardianAccessStatus: `pending|approved|revoked`

## Tables (migration 0003_v3_training, down_revision 0002_v2_scheduling)

- `lesson_feedback`: id, booking_id UNIQUE FK bookings, learner_id FK,
  instructor_id FK instructors, enrollment_id FK, lesson_objective,
  skills_practised (JSON list[str]), strengths, improvement_areas,
  observed_difficulties, instructor_comments, instructor_private_notes,
  next_steps, lesson_outcome (nullable while draft), recommendation
  (nullable while draft), report_status, is_corrected bool default false,
  revision_count int default 0, submitted_at nullable, created_by FK users,
  updated_by FK users, timestamps. Index learner_id, instructor_id.
- `skill_categories`: id, name, description, vehicle_type
  (`car|two_wheeler`, nullable = both), course_id FK nullable, is_active,
  display_order, timestamps.
- `driving_skills`: id, category_id FK, name, description, is_essential
  bool default false, is_active, display_order, timestamps.
- `skill_assessments`: id, learner_id FK, enrollment_id FK nullable,
  booking_id FK nullable, instructor_id FK, driving_skill_id FK,
  rating int NULL (= Not Assessed) CHECK 1..5, observation, assessment_date
  (timestamptz), created_by FK users, created_at. Indexes learner+skill.
  Never updated/deleted via API (history).
- `training_recommendations`: id, learner_id FK, enrollment_id FK nullable,
  instructor_id FK nullable, driving_skill_id FK nullable,
  related_feedback_id FK lesson_feedback nullable, recommendation_text,
  priority, review_status default pending, reviewed_at nullable,
  reviewed_by FK users nullable, created_by FK users, timestamps.
- `theory_categories`: id, name, description, display_order, is_active, timestamps.
- `theory_questions`: id, category_id FK, question_text, question_image_url
  nullable, difficulty_level, explanation nullable, is_active, timestamps.
- `theory_answer_options`: id, question_id FK cascade, option_text,
  is_correct bool, display_order.
- `practice_tests`: id, title, description, duration_minutes int,
  question_count int, passing_percentage int, difficulty_level nullable,
  category_ids JSON list[str], randomize_questions bool default true,
  show_explanations bool default true, is_active, created_by FK, timestamps.
- `practice_test_attempts`: id, practice_test_id FK, learner_id FK,
  started_at, expires_at, submitted_at nullable, time_taken_seconds nullable,
  total_questions int, correct_answers int default 0, incorrect_answers int
  default 0, unanswered_questions int default 0, score_percentage float
  nullable, result_status nullable, attempt_status, timestamps.
- `practice_test_responses`: id, attempt_id FK cascade, question_id FK,
  selected_option_id FK nullable, is_correct bool nullable, display_order,
  answered_at nullable. UNIQUE(attempt_id, question_id). Rows created at
  attempt start = the attempt's fixed question set.
- `readiness_assessments`: id, learner_id FK, enrollment_id FK nullable,
  instructor_id FK, assessment_date, practical_training_status,
  skill_assessment_summary, theory_performance_summary, safety_observations,
  additional_practice_requirements, readiness_status, instructor_remarks,
  created_by FK, created_at. History preserved.
- `guardian_access`: id, learner_id FK, guardian_user_id FK users,
  relationship nullable str, access_status default pending, requested_by FK
  users nullable, approved_by FK users nullable, approved_at nullable,
  revoked_at nullable, timestamps. UNIQUE(learner_id, guardian_user_id)
  partial-ish: enforce in service (re-request after revoke reopens row).

## Endpoints (all /api/v1, Bearer JWT)

### Training dashboard / instructor
- `GET /training/dashboard` owner/staff →
  `{active_learners_in_training, completed_lessons_total, pending_reports,
  learners_requiring_improvement, pending_skill_assessments,
  recent_theory_attempts:[attempt summary+learner_name], learners_awaiting_readiness,
  recent_feedback:[feedback summary]}`
  Definitions: active learners = learner status active; pending_reports =
  completed bookings without submitted feedback; learners_requiring_improvement
  = distinct learners with any current skill rating ≤2 or high-priority
  pending recommendation; pending_skill_assessments = learners with completed
  lessons but zero skill assessments; awaiting_readiness = learners with ≥1
  completed lesson and no readiness assessment or latest status in
  (not_evaluated, training_in_progress, needs_more_practice).
- `GET /training/instructor/dashboard` instructor →
  `{assigned_learners_count, completed_lessons_count, pending_reports_count,
  pending_feedback:[lesson history item], learners_requiring_attention:[{learner_id,
  learner_name, reason}], recent_reports:[feedback summary]}`
- `GET /training/instructor/learners?search=&page=&page_size=` instructor →
  envelope of `{learner_id, learner_code, full_name, course_name,
  completed_lessons, remaining_lessons, latest_lesson_at, latest_feedback_at,
  skills_requiring_attention_count, latest_theory_score_percentage,
  readiness_status}`

### Lesson history + feedback
- `GET /training/learners/{learner_id}/lesson-history?status=&instructor_id=&course_id=&date_from=&date_to=&page=&page_size=`
  can_view_learner. Items (newest first):
  `{booking_id, booking_code, learner_id, learner_name, instructor_id,
  instructor_name, vehicle_id, vehicle_registration, course_id, course_name,
  enrollment_id, start_datetime, end_datetime, lesson_duration_minutes,
  lesson_type, booking_status, report_status: "pending"|"draft"|"submitted"|"corrected"|null,
  feedback_id}` — report_status null when booking not completed;
  "corrected" when submitted && is_corrected. Default: all statuses except
  cancelled/no_show excluded ONLY when `completed_only=true`; default returns
  scheduled/confirmed/completed (history). Response also includes `summary`:
  `{total_completed, latest_completed_at, reports_submitted, reports_pending}`
  alongside envelope fields.
- `GET /training/lessons/{booking_id}` can_view_learner(booking.learner) →
  `{lesson: history item, feedback: feedback|null, skill_assessments:[...],
  recommendations:[...]}`
- `GET /training/feedback/pending?page=&page_size=` instructor (own) or
  staff/owner (all) → envelope of lesson-history items (completed, no
  submitted feedback). MUST be registered before `/training/feedback/{id}`.
- `GET /training/lessons/{booking_id}/feedback` can_view_learner → feedback or 404.
- `POST /training/lessons/{booking_id}/feedback` instructor-assigned or
  staff/owner. Body: feedback fields + `report_status` draft|submitted.
  Rules: booking must be completed (else 422); instructor must be the
  booking's instructor (staff/owner may submit on behalf, recorded);
  existing feedback → 409 `{detail, existing_id}`. Submitted requires
  lesson_outcome + recommendation + strengths + improvement_areas +
  instructor_comments non-empty (422 listing missing). 201.
- `PATCH /training/feedback/{feedback_id}` author instructor or staff/owner.
  Editing a submitted report = correction: snapshot old values into audit
  metadata, set is_corrected=true, revision_count++. Draft→submitted sets
  submitted_at + same required-field validation. Submitted→draft forbidden 422.
- `GET /training/learners/{learner_id}/feedback?page=&page_size=`
  can_view_learner; learner/guardian see submitted only, private notes stripped.

Feedback object: all table fields + `learner_name, instructor_name,
booking_code, lesson_date, course_name, vehicle_registration`.

### Skills
- `GET /training/skills/categories?vehicle_type=&include_inactive=false`
  any authenticated → `[{id,name,description,vehicle_type,course_id,is_active,
  display_order, skills:[{id,name,description,is_essential,is_active,display_order}]}]`
- `POST /training/skills/categories` owner/staff; `PATCH .../{category_id}` owner/staff.
- `POST /training/skills/categories/{category_id}/skills` owner/staff;
  `PATCH /training/skills/{skill_id}` owner/staff.
- `GET /training/learners/{learner_id}/skills` can_view_learner →
  `{vehicle_type, categories:[{...category, skills:[{skill fields,
  current_rating: int|null, current_observation, last_assessed_at,
  last_instructor_name, assessment_count, previous_rating: int|null,
  trend: "improved"|"declined"|"unchanged"|"new"|"not_assessed"}]}],
  summary:{applicable_skills, assessed_skills, competent_skills (rating>=4),
  requiring_improvement (rating<=2), not_assessed}}`
  Applicable = active categories matching learner's current enrollment course
  vehicle_type (or both) — fall back to latest enrollment, else all.
  current = latest assessment per skill (rating null counts as not assessed
  only if it is the latest record; an explicit Not Assessed record resets).
- `POST /training/skill-assessments` instructor-assigned-to-learner or
  staff/owner. Body `{learner_id, enrollment_id?, booking_id?,
  assessments:[{driving_skill_id, rating: 1..5|null, observation?}]}`.
  Booking if given must belong to learner; instructor derived from user
  (staff must pass instructor_id). 201 → list created.
- `GET /training/learners/{learner_id}/skill-history?skill_id=&page=&page_size=`
  can_view_learner → envelope, newest first, with skill_name, instructor_name.

### Progress + recommendations
- `GET /training/learners/{learner_id}/progress` can_view_learner →
  `{learner:{id,learner_code,full_name,status}, course:{id,name,vehicle_type}|null,
  enrollment:{id,status,total_lessons,completed_lessons,upcoming_lessons,
  remaining_lessons,cancelled_lessons,no_show_lessons,extra_lessons,
  lesson_completion_percentage, basis: str}|null,
  skills:{applicable,assessed,competent,requiring_improvement,not_assessed,
  skill_progress_percentage (assessed/applicable), average_current_rating|null,
  basis: str},
  theory:{attempts,highest_score_percentage,latest_score_percentage,
  average_score_percentage,latest_attempt_at, basis: str},
  readiness:{status, assessed_at, instructor_name, remarks}|{status:"not_evaluated"},
  latest_feedback: feedback summary|null,
  recommendations:[open recommendations],
  charts:{skill_trend:[{date, average_rating}], theory_trend:[{date,
  score_percentage, test_title}], lesson_activity:[{month, completed}]} }`
  Percentages rounded 1dp. NO combined overall percentage.
- `GET /training/learners/{learner_id}/recommendations?review_status=` can_view.
- `POST /training/learners/{learner_id}/recommendations` instructor-assigned
  or staff/owner. `PATCH /training/recommendations/{id}` creator instructor
  or staff/owner (text/priority/review_status; reviewed sets reviewed_at/by).

### Theory practice tests
- `GET /practice-tests/categories` any auth → list.
  `POST /practice-tests/categories` owner/staff. (Register before `/{test_id}`.)
- `GET /practice-tests/questions?category_id=&search=&page=&page_size=`
  owner/staff only (includes is_correct + explanation).
  `POST /practice-tests/questions` owner/staff body `{category_id,
  question_text, question_image_url?, difficulty_level, explanation?,
  options:[{option_text,is_correct}]}` validate ≥2 options, exactly 1 correct.
  `PATCH /practice-tests/questions/{question_id}` owner/staff.
- `GET /practice-tests` any auth → list of tests (learner/guardian: active
  only) each + `{available_questions, my_attempts, my_best_score_percentage,
  my_latest_score_percentage}` (my_* null for staff).
- `POST /practice-tests` owner/staff; `GET /practice-tests/{test_id}`;
  `PATCH /practice-tests/{test_id}` owner/staff.
- `POST /practice-tests/{test_id}/start` learner only (own learner_id).
  Select questions: active questions in category_ids (empty = all),
  difficulty filter if set, randomize if configured else display order,
  take question_count; if fewer available → 422. Creates attempt +
  response rows. 201 →
  `{attempt_id, test:{id,title,duration_minutes,passing_percentage,
  question_count}, started_at, expires_at, questions:[{question_id,
  question_text, question_image_url, category_name, display_order,
  options:[{option_id, option_text}]}]}` — NEVER is_correct/explanation.
- `POST /practice-tests/attempts/{attempt_id}/submit` learner owner of
  attempt. Body `{answers:[{question_id, selected_option_id|null}]}`.
  Already submitted → 409. Past expires_at → mark expired, still score
  submitted answers? Spec: handle expired safely → if now > expires_at +
  60s grace: attempt_status=expired, score whatever answers provided,
  result returned with attempt_status expired. Backend scores. →
  result object (below).
- `GET /practice-tests/attempts/{attempt_id}/result` attempt learner or
  staff/owner or can_view_learner → `{attempt_id, test_id, test_title,
  learner_id, started_at, submitted_at, time_taken_seconds, total_questions,
  correct_answers, incorrect_answers, unanswered_questions,
  score_percentage, passing_percentage, result_status, attempt_status,
  category_performance:[{category_name,total,correct}],
  review:[{question_id, question_text, category_name, selected_option_id,
  correct_option_id, is_correct, explanation, options:[...]}]}` —
  review included only if submitted/expired AND test.show_explanations
  (staff always). In-progress attempt → 409 on result (use start payload).
- `GET /learners/{learner_id}/practice-test-history?page=&page_size=`
  can_view_learner → `{summary:{attempts,highest,latest,average,
  category_performance:[...]}, items:[attempt summaries], total,page,page_size}`

### Readiness
- `GET /training/learners/{learner_id}/readiness` can_view →
  `{current: assessment|null, history:[assessments newest first],
  criteria:{lessons_completed, lessons_total, essential_skills_total,
  essential_skills_competent, essential_skills_not_assessed:[names],
  skills_requiring_improvement:[names], theory_attempts,
  theory_best_score_percentage, theory_latest_score_percentage}}`
- `POST /training/learners/{learner_id}/readiness` instructor assigned to
  learner or staff/owner (staff pass instructor_id). Body per table.
  `recommended_for_test` requires safety_observations non-empty (422).
  Never auto-created. 201.
- `GET /training/readiness/pending` staff/owner/instructor(own learners) →
  learners awaiting readiness (definition as dashboard) list.
  Register before `/training/readiness/{assessment_id}`.
- `GET /training/readiness/{assessment_id}` can_view_learner of its learner.

### Guardians
- `POST /guardians/accounts` owner/staff `{email, full_name, password}` →
  creates user role=guardian (409 if email exists). Returns user summary.
- `POST /guardians/access-requests` — staff/owner: `{learner_id,
  guardian_user_id, relationship?}`; guardian: `{learner_id, relationship?}`
  (self). Creates/reopens pending link. 201.
- `GET /guardians/access-requests?status=&page=&page_size=` owner/staff →
  envelope with learner_name/code, guardian_name/email.
- `PATCH /guardians/access-requests/{id}/approve` owner/staff → approved,
  audit. `PATCH .../revoke` owner/staff → revoked, audit.
- `GET /guardians/learners` guardian → approved links
  `[{learner_id, learner_code, full_name, relationship, approved_at}]`.
  Staff/owner → all approved links.
- Guardian read access flows through can_view_learner on progress/history/
  feedback(submitted, no private notes)/skills/theory history/readiness/
  recommendations. Guardian cannot write anything (403).

### Users (existing) — check V1 users routes support creating
instructor/learner users; extend role validation to include guardian only if
needed for account creation paths above (guardian accounts via
/guardians/accounts, so maybe no change). Instructor login linking already
exists via instructors.user_id (V2) — verify and reuse.

## Seed (idempotent, create-if-absent, never overwrite edits)

- Car skill template: spec categories A–F with all listed skills
  (vehicle_type=car), essential flags on safety-critical skills
  (brake control, mirror usage, blind-spot, safe distance, speed management,
  hazard identification, traffic signal compliance, pedestrian awareness…).
- Two-wheeler template: categories Vehicle Familiarisation, Basic Riding
  Control (throttle, clutch/gears where applicable, front/rear brake,
  balance at low speed), Road Awareness, Traffic Handling, Parking &
  Manoeuvres (slow-speed turns, U-turn, parking), Safety & Decision Making —
  suitable scooter/motorcycle skills, vehicle_type=two_wheeler.
- Theory categories: Traffic Signs, Traffic Rules, Driving Knowledge.
- ≥30 original MCQs (10+ per category) with 4 options, 1 correct,
  explanation. Original wording, India-context general knowledge, no claim
  of official RTO content. Clearly internal practice.
- Practice tests: "Traffic Signs & Rules Practice" (categories signs+rules,
  15 questions, 20 min, pass 60%), "Driving Knowledge Practice"
  (knowledge+rules, 10 questions, 15 min, pass 60%), both active,
  randomize true, show_explanations true. Description states internal
  practice, not an official RTO exam.

## Frontend pages (existing design system/sidebar, role-aware)

- Sidebar: Training (all roles), Practice Tests (all), Guardians
  (owner/staff/guardian). Learner profile: link to progress page.
- `/training` — staff: training dashboard cards + pending reports +
  awaiting readiness + recent theory activity; instructor: instructor
  dashboard + pending feedback + assigned learners; learner: redirect/link
  to own progress; guardian: linked learners list → progress.
- `/training/learners/[learnerId]` — progress page, tabs: Overview
  (dimension cards with basis text + Recharts: skill trend line, theory
  trend line, lesson activity bar), Lesson History (filters, report status,
  open lesson), Skill Assessment (categories, current vs previous rating,
  trend, assess action for instructor/staff), Theory Tests (history summary
  + attempts + link to practice tests), Instructor Feedback (list),
  Readiness (criteria + current + history + submit form for instructor/staff),
  Recommendations section (in Overview or own tab area).
- `/training/lessons/[bookingId]` — lesson detail: details, feedback view,
  skill assessments, recommendations; actions: submit/edit feedback,
  assess skills, add recommendation (role-gated).
- `/training/lessons/[bookingId]/feedback` — feedback form (draft save +
  submit), prefilled lesson details, validation mirroring backend required
  fields for submit.
- Skill assessment form: modal or section on lesson/learner page — rate each
  applicable skill 1–5 or Not Assessed + observation; submit bulk.
- `/training/skills` — skill template management (owner/staff edit;
  others view).
- `/practice-tests` — test list w/ duration, questions, my best/latest;
  staff: create/edit test, manage questions/categories (forms).
- `/practice-tests/[testId]` — detail + start (learner) + my history.
- `/practice-tests/attempt/[attemptId]` — taking UI: timer countdown to
  expires_at, question navigation, answer selection, submit confirm;
  state kept client-side; on submit → result view (score, pass/fail,
  category performance, review with explanations when provided).
  Attempt questions must survive refresh: store start payload in
  sessionStorage keyed by attempt_id (answers too); if absent, show
  message + link back (backend has no resume endpoint).
- `/guardians` — staff: create guardian account, link to learner, approve/
  revoke list; guardian: my linked learners.
- Recharts added to dependencies; charts only from backend data; empty
  states when no data (no fabricated values).
- Loading/empty/error states everywhere; responsive; role-based visibility
  (backend still enforces).

## Tests

Backend pytest `backend/tests/test_training.py` (+ practice tests/guardians
may be separate files): cover spec §12 backend list. Frontend Vitest:
spec §12 frontend list. E2E Playwright `tests/e2e/training.spec.ts`:
27-step journey (may compress logins but cover: instructor feedback →
skills → recommendation → progress → learner view → theory test scored →
readiness → cross-learner 403). V1+V2 suites stay green.
