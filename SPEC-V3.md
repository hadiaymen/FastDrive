## VERSION 3 — TRAINING MANAGEMENT & LEARNER PROGRESS TRACKING
### FirstGear Driving School Management System

---

# 1. PROJECT OBJECTIVE

Continue developing the existing **FirstGear Driving School Management System** by implementing:

**Version 3 – Training Management and Learner Progress Tracking.**

The main objective is to build a complete training management module that helps the driving school monitor each learner's practical driving progress, instructor feedback, skill development, theory knowledge, and readiness for the driving test.

V3 must connect directly with the existing V1 Learner Management and V2 Scheduling Management modules.

The system should allow:

- Instructors to record lesson feedback after every completed driving lesson.
- Instructors to evaluate individual driving skills.
- Office staff to monitor learner progress.
- Learners to view their own training progress.
- Parents or authorised guardians to view learner progress when access is permitted.
- Learners to take online driving theory practice tests.
- The system to calculate progress using recorded assessments.
- Instructors to evaluate whether a learner is ready for the driving test.
- The school to identify learners who need additional training.

The system must be suitable for real driving school operations, not just a frontend demonstration.

**IMPORTANT:** Do not create a separate application. Integrate V3 into the existing FirstGear Driving School Management System.

Do not break or unnecessarily rewrite existing V1 and V2 functionality.

---

# 2. STRICT DEVELOPMENT INSTRUCTIONS

Before implementing anything:

1. Inspect the complete existing repository.
2. Understand the existing frontend and backend architecture.
3. Inspect the V1 Learner Management implementation.
4. Inspect the V2 Scheduling Management implementation.
5. Identify existing learner, enrollment, course, instructor, vehicle, booking, and lesson records.
6. Inspect the existing authentication and role-based permission system.
7. Identify reusable components, API services, database models, and UI layouts.
8. Check the current application for errors before modifying it.

### Mandatory development rules

- Reuse existing learner records.
- Reuse existing instructor records.
- Reuse existing course and enrollment records.
- Reuse completed lesson records from V2.
- Do not create duplicate learner or instructor tables unnecessarily.
- Do not create another authentication system.
- Do not duplicate scheduling functionality.
- Do not delete existing functionality.
- Do not replace the existing technology stack.
- Do not use static data as a replacement for backend functionality.
- Do not create non-functional buttons or forms.
- Do not mark features as complete without testing them.
- Use database migrations for schema changes.
- Keep all training-related business logic in the backend.

If existing V1 or V2 implementations differ from this specification, adapt the implementation to the existing architecture while preserving the required functionality.

---

# 3. REQUIRED TECHNOLOGY STACK

Use the previously selected technology stack.

## Frontend

- React.js with Next.js
- TypeScript
- Tailwind CSS
- TanStack Query for server state
- Zustand for UI state
- React Hook Form for forms
- Zod for frontend validation
- Axios for API communication
- Recharts for progress charts and analytics
- Lucide React for icons

## Backend

- Python
- FastAPI
- SQLAlchemy ORM
- Alembic for database migrations
- Pydantic for request and response validation
- JWT authentication
- Role-based access control

## Database and infrastructure

- PostgreSQL
- Redis for caching and background jobs where required
- FastAPI background tasks or the existing Celery/APScheduler infrastructure for notifications
- S3-compatible private object storage if report attachments are required
- Docker and Docker Compose

## Testing

- Pytest for backend testing
- Vitest for frontend testing
- Playwright for end-to-end testing
- GitHub Actions for CI

Do not introduce unnecessary frameworks or replace existing dependencies without a clear technical reason.

---

# 4. INTEGRATION WITH V1 AND V2

V3 must use information already stored in the existing application.

## V1 — Learner Management Integration

Reuse:

- Learner ID
- Learner name
- Contact information
- Enrollment ID
- Selected course
- Course start date
- Course status
- Learner profile
- Guardian information, if available and authorised
- Document information where relevant

## V2 — Scheduling Management Integration

Reuse:

- Booking ID
- Learner ID
- Instructor ID
- Vehicle ID
- Lesson date
- Lesson start and end time
- Lesson duration
- Booking status
- Completed lesson status
- Lesson type
- Enrollment relationship

### Critical integration rule

Training feedback must be linked to an actual completed lesson from V2.

An instructor must not be able to submit a normal lesson feedback report for a lesson that:

- Has not been scheduled.
- Is still pending.
- Has been cancelled.
- Has not been marked completed.
- Belongs to another instructor without authorised reassignment.

Allow authorised corrections through a controlled amendment workflow with an audit record.

Do not create a second lesson booking system.

---

# 5. USER ROLES AND PERMISSIONS

Reuse the existing V1/V2 roles.

- Owner
- Office Staff
- Instructor
- Learner
- Parent/Guardian, if supported by the existing authentication and account model.

### Role responsibilities

**Owner**

- View all learner progress.
- View instructor reports.
- Monitor training performance.
- View theory test statistics.
- Configure assessment criteria.
- Review learner readiness.
- View training analytics.

**Office Staff**

- View learner progress.
- View submitted lesson reports.
- Monitor pending reports.
- View practice test results.
- Identify learners requiring attention.
- Generate and share authorised progress reports.

**Instructor**

- View assigned learners.
- View their completed lesson records.
- Submit lesson feedback.
- Assess driving skills.
- Add improvement recommendations.
- Review learner progress.
- Recommend additional training.
- Submit driving test readiness assessments.

**Learner**

- View personal progress.
- View lesson history.
- View instructor feedback.
- View skill assessment results.
- Take theory practice tests.
- View practice test history.
- View recommendations for improvement.
- View test-readiness status.

**Parent/Guardian**

- Access learner progress only when explicitly linked and authorised.
- View permitted lesson reports.
- View skill progress.
- View theory practice results.
- View instructor recommendations.

Parents or guardians must not automatically receive access simply because they are listed as an emergency contact.

Require a verified account relationship and explicit access permission.

Enforce all permissions in FastAPI, not only in the frontend.

---

# 6. V3 CORE MODULES

## MODULE 1 — LESSON HISTORY MANAGEMENT

Create a complete lesson history section within each learner's profile.

This module must retrieve completed lessons from V2.

### Required lesson information

- Lesson ID
- Booking ID
- Learner
- Instructor
- Vehicle
- Course
- Lesson date
- Start time
- End time
- Duration
- Lesson type
- Completion status
- Feedback submission status

### Required functionality

1. Display all completed lessons.
2. Show the newest lessons first.
3. Filter lessons by date.
4. Filter by instructor.
5. Filter by course.
6. Open an individual lesson.
7. View the associated instructor feedback.
8. View the skill assessment for that lesson.
9. View improvement recommendations.
10. Show lessons without submitted reports.

### Lesson history statuses

- Scheduled
- Completed
- Report Pending
- Report Submitted
- Corrected

Only completed lessons should normally appear as eligible for training assessment.

Do not count cancelled lessons or no-shows as completed practical training sessions.

### Lesson history page

Display:

- Total completed lessons.
- Latest completed lesson.
- Number of reports submitted.
- Number of reports pending.
- Recent instructor feedback.
- Progress summary.

Provide a clear chronological history.

---

## MODULE 2 — INSTRUCTOR LESSON FEEDBACK

This is one of the main features of V3.

After completing a driving lesson, the assigned instructor should be able to submit a structured lesson feedback report.

### Feedback form fields

**Lesson details**

- Learner name
- Lesson ID
- Booking ID
- Instructor name
- Lesson date
- Course
- Vehicle used

Retrieve these details automatically from the existing V2 records.

**Training feedback**

- Lesson objective
- Skills practised
- What the learner performed well
- Areas requiring improvement
- Mistakes or difficulties observed
- Instructor comments
- Recommended next steps

**Lesson outcome**

- Excellent
- Good
- Satisfactory
- Needs Improvement
- Unsatisfactory

**Instructor recommendation**

- Continue with the planned training.
- Repeat the current skill.
- Practise specific skills.
- Schedule additional practice.
- Review theory knowledge.
- Consider readiness assessment.

### Required functionality

1. Instructor opens their completed lesson list.
2. Instructor selects a lesson.
3. The system retrieves the lesson details.
4. Instructor fills in the feedback form.
5. Instructor saves the report.
6. Backend validates the report.
7. The report is linked to the lesson and learner.
8. The learner's training history is updated.
9. Authorised users can view the report.

### Feedback rules

- Only the assigned instructor or an authorised staff member can submit feedback.
- One active feedback report should exist per lesson.
- Prevent accidental duplicate submissions.
- Allow authorised corrections.
- Preserve the original report in the audit history.
- Record who created and modified the report.
- Record submission timestamps.

Allow an instructor to save an incomplete report as a draft if needed.

A draft must not appear as a completed report.

---

## MODULE 3 — DRIVING SKILL ASSESSMENT

Build a structured skill assessment system.

The instructor should be able to evaluate individual driving skills rather than providing only general comments.

Create configurable skill categories.

### Suggested practical driving skills

**A. Vehicle Familiarisation**

- Understanding vehicle controls.
- Seat and mirror adjustment.
- Starting and stopping.
- Basic vehicle handling.

**B. Basic Driving Control**

- Steering control.
- Clutch control, where applicable.
- Gear shifting, where applicable.
- Accelerator control.
- Brake control.
- Smooth starting and stopping.

**C. Road Awareness**

- Mirror usage.
- Indicator usage.
- Blind-spot awareness.
- Observation.
- Maintaining safe distance.
- Recognising road signs.

**D. Traffic Handling**

- Lane discipline.
- Turning.
- Junction handling.
- Traffic signal compliance.
- Pedestrian awareness.
- Roundabout handling, where applicable.
- Overtaking awareness.

**E. Parking and Manoeuvres**

- Parallel parking.
- Reverse parking.
- Turning in restricted spaces.
- Reversing control.
- Hill starts, where applicable.

**F. Safety and Decision Making**

- Speed management.
- Hazard identification.
- Defensive driving.
- Following traffic rules.
- Safe decision making.
- Emergency response awareness.

### Skill rating scale

Use a consistent five-level rating system:

| Rating | Meaning |
|---|---|
| 1 | Not Introduced |
| 2 | Needs Significant Practice |
| 3 | Developing |
| 4 | Competent |
| 5 | Consistently Demonstrated |

Allow an additional status:

- Not Assessed

This is important because a skill that has not been assessed must not be treated as a failed skill.

### Required functionality

1. Display the skill categories.
2. Allow instructors to assess individual skills.
3. Record the rating.
4. Add observations.
5. Record the assessment date.
6. Link the assessment to the relevant lesson.
7. Track the same skill across multiple lessons.
8. Display skill improvement over time.
9. Identify skills requiring additional practice.
10. Allow authorised reassessment.

### Assessment rules

- Skill ratings must be stored individually.
- Do not overwrite previous assessments.
- Maintain historical records.
- Do not automatically increase skill ratings.
- Do not mark a skill competent based only on lesson attendance.
- Allow different skill categories depending on the course and vehicle type.
- Two-wheeler and car assessments should use suitable skill templates.

Create configurable assessment templates so the owner can add or modify skills without changing application code.

---

## MODULE 4 — LEARNER PROGRESS TRACKING

Build a learner progress dashboard.

The system should combine:

- Completed lessons from V2.
- Instructor feedback.
- Practical skill assessments.
- Theory practice test results.
- Instructor recommendations.

### Progress dashboard information

Display:

- Learner name.
- Course name.
- Total included lessons.
- Completed lessons.
- Remaining lessons.
- Training progress.
- Skills assessed.
- Competent skills.
- Skills requiring improvement.
- Latest instructor feedback.
- Latest practice test score.
- Current readiness status.

### Progress indicators

Use clear progress indicators and charts.

Suggested visualisations:

1. Lesson completion progress.
2. Skill assessment progress.
3. Skill improvement over time.
4. Theory practice test performance.
5. Training activity history.

Use Recharts for meaningful charts.

Do not create charts with fabricated values.

All displayed values must come from the backend.

### Progress calculation

Keep different progress dimensions separate.

**Lesson completion percentage**

Calculate from the actual completed lesson records and the enrollment's lesson allowance.

**Skill assessment progress**

Calculate from applicable assessed skills and their current assessment status.

**Theory performance**

Calculate from recorded practice test results.

**Overall readiness**

Do not calculate this by simply averaging unrelated percentages.

Use a clear readiness evaluation process based on the applicable skill criteria, instructor assessment, and theory requirements.

Display the basis of the progress calculation so that staff and learners understand it.

---

## MODULE 5 — SKILL IMPROVEMENT AND TRAINING RECOMMENDATIONS

Use the assessment history to help instructors identify skills that need attention.

### Required functionality

- Show skills with low ratings.
- Show skills that have not been assessed.
- Show skills that have improved.
- Show skills that have not improved.
- Display the latest instructor observations.
- Allow instructors to recommend specific practice activities.
- Record follow-up recommendations.
- Track whether recommendations have been reviewed.

### Recommendation examples

- Practise clutch control.
- Improve mirror-checking habits.
- Repeat parallel parking.
- Improve road-sign recognition.
- Practise smooth braking.
- Improve junction observation.
- Work on lane discipline.

### Recommendation fields

- Learner ID
- Related skill
- Related lesson
- Instructor ID
- Recommendation text
- Priority
- Created date
- Review status
- Review date

### Priority levels

- Low
- Medium
- High

### Important rules

- Recommendations must be linked to actual assessment results or instructor observations.
- Do not generate unsupported claims about learner performance.
- Instructors must be able to review and edit their recommendations.
- Learners should be able to view recommendations.
- Office staff should be able to identify learners requiring additional attention.

Do not introduce AI-based performance predictions unless a separately approved and validated feature is added later.

---

## MODULE 6 — ONLINE THEORY PRACTICE TESTS

Build an online theory practice test module for learners.

Learners should be able to practise traffic rules, road signs, and driving knowledge through the application.

### Question categories

**A. Traffic Signs**

- Mandatory signs.
- Cautionary signs.
- Informatory signs.
- Road markings.
- Signal indications.

**B. Traffic Rules**

- Road safety rules.
- Speed limits.
- Lane discipline.
- Overtaking rules.
- Parking rules.
- Junction rules.

**C. Driving Knowledge**

- Basic vehicle knowledge.
- Safe driving practices.
- Defensive driving.
- Emergency situations.
- Responsibilities of drivers.

### Question types

Support:

- Multiple-choice questions.
- Single correct answer.
- Optional image-based questions for road signs.

Keep question content configurable through the database.

### Practice test configuration

The owner or authorised staff should be able to configure:

- Test title.
- Description.
- Question categories.
- Number of questions.
- Duration.
- Passing percentage.
- Difficulty level.
- Active/inactive status.

### Learner test workflow

1. Learner opens the practice test page.
2. The system displays available tests.
3. Learner selects a test.
4. The system creates a test attempt.
5. Questions are displayed.
6. Learner selects answers.
7. Learner submits the test.
8. Backend evaluates the answers.
9. The result is saved.
10. Learner sees the score and feedback.

### Test result information

Display:

- Test name.
- Attempt date.
- Total questions.
- Correct answers.
- Incorrect answers.
- Unanswered questions.
- Score percentage.
- Pass/fail status.
- Time taken.

### Important test rules

- The backend must calculate the result.
- Do not trust frontend-submitted scores.
- Store each attempt separately.
- Do not overwrite previous attempts.
- Prevent duplicate submissions for the same attempt.
- Validate question and answer IDs.
- Do not expose correct answers before submission.
- Randomise questions where configured.
- Save test attempt status.
- Handle expired test sessions correctly.

### Practice test history

Display:

- All previous attempts.
- Highest score.
- Latest score.
- Average score.
- Number of attempts.
- Performance by category.

Allow learners to review correct answers and explanations after submission if the test configuration permits it.

**Important:** These are internal driving school practice tests. Do not present them as official government or RTO examinations.

Use original or properly licensed question content. Do not claim that the question bank is officially approved unless verified.

---

## MODULE 7 — INSTRUCTOR PROGRESS REVIEW

Provide instructors with a page to monitor the learners assigned to them.

### Display information

- Learner name.
- Course.
- Completed lessons.
- Remaining lessons.
- Latest lesson.
- Latest feedback.
- Skill assessment summary.
- Skills requiring attention.
- Practice test performance, if permitted.
- Current readiness status.

### Required functionality

1. Search assigned learners.
2. Open learner progress.
3. View completed lesson history.
4. Submit pending lesson feedback.
5. Assess driving skills.
6. Add recommendations.
7. Review earlier assessments.
8. Submit a readiness assessment.
9. Identify learners needing additional training.

An instructor must not be able to access unrelated learner records.

---

## MODULE 8 — PARENT/GUARDIAN PROGRESS ACCESS

Provide optional parent or guardian progress access.

This feature must integrate with the existing V1 learner and account structure.

### Required information

Depending on the permission granted, parents or guardians may view:

- Lesson completion summary.
- Completed lesson history.
- Instructor feedback.
- Skill progress.
- Theory practice test performance.
- Improvement recommendations.
- General training status.

### Access requirements

1. A guardian must be explicitly linked to the learner.
2. The learner or authorised school administrator must approve access according to the school's policy.
3. The guardian must authenticate using their own account.
4. The guardian can only access the linked learner.
5. Access can be revoked.
6. Record access and permission changes in the audit log.

Do not allow parents to edit instructor assessments.

Do not expose private instructor notes that are not intended for guardian viewing.

If guardian accounts are not implemented in V1, extend the existing account model carefully rather than creating an insecure public access page.

---

## MODULE 9 — DRIVING TEST READINESS ASSESSMENT

Build a structured readiness assessment to help instructors determine whether a learner is prepared for the driving test.

This is an internal school assessment, not an official RTO certification.

### Readiness criteria

Consider:

- Required practical lessons completed.
- Required driving skills assessed.
- Essential safety skills demonstrated.
- Consistent vehicle control.
- Road awareness.
- Traffic rule knowledge.
- Theory practice test performance.
- Instructor recommendation.

### Readiness statuses

- Not Evaluated
- Training in Progress
- Needs More Practice
- Almost Ready
- Recommended for Driving Test

### Required functionality

1. Instructor opens learner progress.
2. Instructor reviews lesson history.
3. Instructor reviews driving skill assessments.
4. Instructor reviews theory test performance.
5. Instructor evaluates readiness criteria.
6. Instructor submits a readiness assessment.
7. The system records the result.
8. Learner and authorised office staff can view the result.
9. Further assessments can be submitted after additional training.

### Readiness assessment fields

- Learner ID
- Enrollment ID
- Instructor ID
- Assessment date
- Practical training status
- Skill assessment summary
- Theory performance summary
- Safety observations
- Additional practice requirements
- Readiness status
- Instructor remarks

### Critical rules

- Do not automatically mark a learner ready simply because all lessons are completed.
- Do not mark a learner ready based only on theory test results.
- Essential safety skills must be considered.
- The final recommendation must be submitted by an authorised instructor.
- Preserve earlier readiness assessments.
- Allow reassessment after further training.
- Clearly show the date and instructor responsible for the recommendation.

Do not automate official RTO test booking or licensing workflows in V3. Those belong to V4.

---

# 7. USER INTERFACE REQUIREMENTS

Build a simple, premium, professional, responsive interface.

The interface should be understandable to learners, instructors, and office staff.

Avoid unnecessary information, complicated dashboards, and excessive visual elements.

Use the existing project's design system, colours, typography, sidebar, navigation, and reusable components.

Do not redesign the entire existing application unnecessarily.

## A. Training Dashboard

Create a training overview page.

Display:

- Total active learners in training.
- Completed lessons.
- Pending instructor reports.
- Learners requiring improvement.
- Pending skill assessments.
- Recent theory test activity.
- Learners awaiting readiness assessment.

Use Recharts only where charts add useful information.

## B. Learner Progress Page

Display:

- Learner information.
- Course information.
- Lesson completion.
- Practical skill progress.
- Theory performance.
- Instructor recommendations.
- Latest instructor feedback.
- Readiness status.

Use tabs or clearly separated sections.

Suggested tabs:

1. Overview
2. Lesson History
3. Skill Assessment
4. Theory Tests
5. Instructor Feedback
6. Readiness

## C. Instructor Dashboard

Display:

- Assigned learners.
- Completed lessons.
- Reports awaiting submission.
- Pending skill assessments.
- Learners requiring attention.
- Recently submitted reports.

Provide direct access to the feedback form.

## D. Lesson Feedback Page

Create a clear structured form.

Use separate sections for:

- Lesson details.
- Training activities.
- Skills practised.
- Performance feedback.
- Recommendations.
- Lesson outcome.

Retrieve lesson details automatically.

## E. Skill Assessment Page

Display:

- Skill categories.
- Individual skills.
- Current ratings.
- Previous ratings.
- Assessment history.
- Instructor observations.

Use simple visual indicators for the five-level rating system.

## F. Theory Practice Page

Display:

- Available practice tests.
- Test duration.
- Number of questions.
- Previous attempts.
- Highest score.
- Latest score.

The test-taking interface should be distraction-free and easy to understand.

## G. Readiness Page

Display:

- Practical lesson completion.
- Essential skills status.
- Theory performance.
- Instructor evaluation.
- Final readiness status.
- Recommended next steps.

Clearly distinguish between a completed training course and a positive driving-test readiness recommendation.

---

# 8. DATABASE DESIGN

Inspect the existing database before creating new tables.

Reuse existing learner, instructor, enrollment, booking, course, and lesson records.

Implement or extend the following entities.

## LessonFeedback

- id
- booking_id
- learner_id
- instructor_id
- lesson_objective
- skills_practised
- strengths
- improvement_areas
- observed_difficulties
- instructor_comments
- lesson_outcome
- recommendation
- report_status
- submitted_at
- created_at
- updated_at

## SkillCategory

- id
- name
- description
- vehicle_type
- course_id
- is_active
- display_order
- created_at
- updated_at

## DrivingSkill

- id
- category_id
- name
- description
- is_active
- display_order

## SkillAssessment

- id
- learner_id
- enrollment_id
- booking_id
- instructor_id
- driving_skill_id
- rating
- observation
- assessment_date
- created_at

Do not overwrite older skill assessments. Each reassessment should create a historical record.

## TrainingRecommendation

- id
- learner_id
- enrollment_id
- instructor_id
- driving_skill_id
- related_feedback_id
- recommendation_text
- priority
- review_status
- created_at
- updated_at

## TheoryQuestion

- id
- category_id
- question_text
- question_image
- difficulty_level
- explanation
- is_active
- created_at
- updated_at

## TheoryAnswerOption

- id
- question_id
- option_text
- is_correct
- display_order

## PracticeTest

- id
- title
- description
- duration_minutes
- question_count
- passing_percentage
- difficulty_level
- is_active
- created_by
- created_at
- updated_at

## PracticeTestQuestion

- id
- practice_test_id
- question_id
- display_order

## PracticeTestAttempt

- id
- practice_test_id
- learner_id
- started_at
- submitted_at
- time_taken
- total_questions
- correct_answers
- incorrect_answers
- unanswered_questions
- score_percentage
- result_status
- attempt_status

## PracticeTestResponse

- id
- attempt_id
- question_id
- selected_option_id
- is_correct
- answered_at

## ReadinessAssessment

- id
- learner_id
- enrollment_id
- instructor_id
- assessment_date
- practical_training_status
- skill_assessment_summary
- theory_performance_summary
- safety_observations
- additional_practice_requirements
- readiness_status
- instructor_remarks
- created_at

## GuardianAccess

Only create or extend this entity if the existing V1 account model does not already provide equivalent functionality.

Suggested fields:

- id
- learner_id
- guardian_user_id
- access_status
- approved_by
- approved_at
- revoked_at
- created_at

## AuditLog

Reuse the existing audit log if available.

Record important actions such as:

- Feedback submission.
- Feedback correction.
- Skill assessment creation.
- Practice test submission.
- Readiness assessment.
- Guardian access approval.
- Guardian access revocation.

Use proper foreign keys, indexes, timestamps, and constraints.

Use Alembic migrations.

Do not manually modify the production database.

---

# 9. BACKEND API REQUIREMENTS

Implement clean FastAPI routers and service layers.

Adapt these routes to the existing project conventions.

## Lesson Feedback APIs

- GET /api/v1/training/learners/{learner_id}/feedback
- GET /api/v1/training/lessons/{booking_id}/feedback
- POST /api/v1/training/lessons/{booking_id}/feedback
- PATCH /api/v1/training/feedback/{feedback_id}
- GET /api/v1/training/feedback/pending

## Skill Assessment APIs

- GET /api/v1/training/skills/categories
- POST /api/v1/training/skills/categories
- PATCH /api/v1/training/skills/categories/{category_id}
- GET /api/v1/training/learners/{learner_id}/skills
- POST /api/v1/training/skill-assessments
- GET /api/v1/training/learners/{learner_id}/skill-history

## Learner Progress APIs

- GET /api/v1/training/learners/{learner_id}/progress
- GET /api/v1/training/learners/{learner_id}/lesson-history
- GET /api/v1/training/learners/{learner_id}/recommendations
- POST /api/v1/training/recommendations
- PATCH /api/v1/training/recommendations/{recommendation_id}

## Theory Practice APIs

- GET /api/v1/practice-tests
- POST /api/v1/practice-tests
- GET /api/v1/practice-tests/{test_id}
- PATCH /api/v1/practice-tests/{test_id}
- POST /api/v1/practice-tests/{test_id}/start
- POST /api/v1/practice-tests/attempts/{attempt_id}/submit
- GET /api/v1/practice-tests/attempts/{attempt_id}/result
- GET /api/v1/learners/{learner_id}/practice-test-history

## Readiness APIs

- GET /api/v1/training/learners/{learner_id}/readiness
- POST /api/v1/training/learners/{learner_id}/readiness
- GET /api/v1/training/readiness/{assessment_id}
- GET /api/v1/training/readiness/pending

## Guardian Access APIs

- GET /api/v1/guardians/learners
- POST /api/v1/guardians/access-requests
- PATCH /api/v1/guardians/access-requests/{request_id}/approve
- PATCH /api/v1/guardians/access-requests/{request_id}/revoke

Do not implement duplicate routes if the existing application already has equivalent endpoints.

### API quality requirements

Every endpoint must include:

- Authentication.
- Role-based permissions.
- Pydantic request and response validation.
- Correct HTTP status codes.
- Consistent error responses.
- Structured logging.
- Database transaction handling where needed.

Do not put complex business logic directly inside route functions.

Use service functions for:

- Feedback submission.
- Skill assessment.
- Progress calculation.
- Practice test evaluation.
- Readiness assessment.
- Guardian permission validation.

---

# 10. CODE STRUCTURE AND READABILITY

Code readability is a major requirement.

Write the code so that a junior developer can understand, modify, and maintain it.

Use the existing repository structure wherever possible.

Suggested backend structure:

backend/
  app/
    main.py
    core/
      config.py
      security.py
      permissions.py
      database.py
    models/
      lesson_feedback.py
      skill_assessment.py
      training_recommendation.py
      theory_test.py
      readiness_assessment.py
    schemas/
      lesson_feedback.py
      skill_assessment.py
      training_progress.py
      practice_test.py
      readiness.py
    api/
      v1/
        routes/
          training.py
          feedback.py
          skills.py
          progress.py
          practice_tests.py
          readiness.py
          guardians.py
    services/
      feedback_service.py
      skill_assessment_service.py
      progress_service.py
      practice_test_service.py
      readiness_service.py
      guardian_access_service.py
    repositories/
      feedback_repository.py
      skill_repository.py
      progress_repository.py
      practice_test_repository.py
    tests/

Suggested frontend structure:

frontend/
  src/
    app/
      training/
      learner-progress/
      lesson-feedback/
      skill-assessment/
      practice-tests/
      readiness/
    components/
      training/
      feedback/
      progress/
      assessment/
      practice-tests/
      common/
    features/
      training/
      lesson-feedback/
      skill-assessment/
      practice-tests/
      readiness/
    hooks/
    services/
    schemas/
    stores/
    types/
    utils/

Adapt these structures to the current application.

### Coding standards

- Use descriptive variable and function names.
- Use TypeScript types instead of unnecessary any.
- Use Pydantic schemas.
- Keep functions short and focused.
- Separate database operations from business logic.
- Avoid duplicate code.
- Use reusable UI components.
- Add docstrings to important backend services.
- Use consistent naming conventions.
- Keep environment configuration outside source code.
- Use meaningful error messages.
- Avoid deeply nested logic.
- Use explicit types for API responses.

A junior developer should be able to understand the purpose of a module without reading the entire application.

---

# 11. VALIDATION AND BUSINESS RULES

Implement these rules centrally in the backend.

1. Lesson feedback must be associated with a valid V2 booking.
2. Normal lesson feedback can only be submitted for completed lessons.
3. The instructor must be authorised to submit the report.
4. Duplicate active lesson reports must be prevented.
5. Feedback corrections must preserve audit history.
6. Skill assessments must be linked to a valid learner and skill.
7. Skill ratings must follow the configured rating scale.
8. Not Assessed must remain different from a low skill rating.
9. Skill reassessments must preserve previous records.
10. Learner progress must be calculated from actual database records.
11. Cancelled lessons must not contribute to completed lesson totals.
12. Draft feedback must not appear as submitted feedback.
13. Theory test scores must be calculated by the backend.
14. Correct answers must not be exposed before submission.
15. Test attempts must not be submitted more than once.
16. Expired test attempts must be handled safely.
17. Each test attempt must retain its own result.
18. Guardian access must be explicitly authorised.
19. Instructors must only access assigned learners unless additional permission exists.
20. Readiness recommendations must be submitted by an authorised instructor.
21. Completing all lessons must not automatically mark a learner ready.
22. Earlier readiness assessments must remain available.
23. Theory practice results must not be represented as official RTO results.
24. All important changes must be auditable.

---

# 12. TESTING REQUIREMENTS

Do not finish V3 without testing actual workflows.

## Backend tests

Test:

- Lesson history retrieval.
- Feedback creation.
- Feedback editing.
- Feedback draft handling.
- Duplicate feedback prevention.
- Feedback permission checks.
- Completed lesson validation.
- Skill category creation.
- Skill assessment creation.
- Skill rating validation.
- Skill reassessment history.
- Progress calculation.
- Recommendation creation.
- Practice test creation.
- Practice test question retrieval.
- Test attempt creation.
- Test answer submission.
- Score calculation.
- Test expiration.
- Duplicate submission prevention.
- Readiness assessment creation.
- Readiness permission checks.
- Guardian access approval.
- Guardian access revocation.
- Learner data privacy.

## Frontend tests

Test:

- Learner progress dashboard.
- Lesson history.
- Instructor feedback form.
- Feedback validation.
- Skill assessment form.
- Skill rating display.
- Progress charts.
- Practice test listing.
- Practice test-taking interface.
- Test result page.
- Readiness assessment page.
- Guardian progress page.
- Role-based visibility.
- Responsive layout.

## End-to-end test

Use Playwright to complete the following workflow.

1. Log in as an instructor.
2. Open the instructor dashboard.
3. Select an assigned learner.
4. Open the completed lesson history.
5. Select a completed lesson from V2.
6. Submit the lesson feedback report.
7. Assess the learner's driving skills.
8. Add an improvement recommendation.
9. Save the assessment.
10. Open the learner progress dashboard.
11. Verify that the new feedback appears.
12. Verify that the skill assessment is displayed.
13. Log in as the learner.
14. Verify that the learner can view their own progress.
15. Open the theory practice test section.
16. Start a practice test.
17. Answer questions.
18. Submit the test.
19. Verify the backend-calculated result.
20. Verify that the result is saved in test history.
21. Log in as the instructor again.
22. Open the learner's readiness assessment.
23. Review lesson history and skill results.
24. Submit a readiness recommendation.
25. Verify that the readiness status is displayed correctly.
26. Attempt to access another learner's records using a modified ID.
27. Confirm that the backend rejects unauthorised access.

---

# 13. REQUIRED ACCEPTANCE CHECKLIST

Do not declare V3 complete until every applicable checklist item has been implemented and verified.

## A. Lesson History Management

- [ ] Retrieve completed lessons from V2.
- [ ] Display learner-wise lesson history.
- [ ] Display instructor information.
- [ ] Display vehicle information.
- [ ] Display lesson date and duration.
- [ ] Display lesson status.
- [ ] Filter lesson history.
- [ ] Open individual lesson details.
- [ ] Show feedback submission status.
- [ ] Prevent feedback on invalid lesson statuses.

## B. Instructor Feedback

- [ ] Instructor can open assigned completed lessons.
- [ ] Lesson information is retrieved automatically.
- [ ] Instructor can submit lesson feedback.
- [ ] Instructor can save a draft.
- [ ] Instructor can submit a completed report.
- [ ] Feedback includes strengths.
- [ ] Feedback includes improvement areas.
- [ ] Feedback includes instructor comments.
- [ ] Feedback includes lesson outcome.
- [ ] Feedback includes recommendations.
- [ ] Duplicate reports are prevented.
- [ ] Authorised corrections are supported.
- [ ] Feedback history is preserved.
- [ ] Learners can view permitted feedback.

## C. Driving Skill Assessment

- [ ] Skill categories are available.
- [ ] Car skill templates are available.
- [ ] Two-wheeler skill templates are available.
- [ ] Individual skills can be assessed.
- [ ] Five-level rating system works.
- [ ] Not Assessed status works.
- [ ] Instructor observations can be recorded.
- [ ] Assessments link to lessons.
- [ ] Skill history is preserved.
- [ ] Reassessment works.
- [ ] Skill progress is displayed.
- [ ] Skills requiring improvement are identified.

## D. Learner Progress Tracking

- [ ] Learner progress dashboard.
- [ ] Lesson completion information.
- [ ] Total lesson allowance.
- [ ] Completed lesson count.
- [ ] Remaining lesson count.
- [ ] Practical skill summary.
- [ ] Competent skill count.
- [ ] Skills requiring improvement.
- [ ] Instructor feedback summary.
- [ ] Theory test performance.
- [ ] Progress charts.
- [ ] Data comes from the backend.
- [ ] Progress calculations are accurate.

## E. Training Recommendations

- [ ] Instructor can add recommendations.
- [ ] Recommendations link to learners.
- [ ] Recommendations can link to skills.
- [ ] Recommendations can link to lessons.
- [ ] Priority levels work.
- [ ] Recommendations can be reviewed.
- [ ] Recommendations appear in learner progress.
- [ ] Learners can view permitted recommendations.

## F. Online Theory Practice Tests

- [ ] Practice test management.
- [ ] Create practice tests.
- [ ] Edit practice tests.
- [ ] Activate/deactivate tests.
- [ ] Question categories.
- [ ] Multiple-choice questions.
- [ ] Image-based road-sign questions.
- [ ] Test duration.
- [ ] Passing percentage.
- [ ] Question randomisation where configured.
- [ ] Start test attempt.
- [ ] Submit answers.
- [ ] Backend score calculation.
- [ ] Pass/fail result.
- [ ] Test attempt history.
- [ ] Highest score.
- [ ] Latest score.
- [ ] Category-wise performance.
- [ ] Duplicate submission prevention.
- [ ] Test expiration handling.
- [ ] Answer explanations after submission where enabled.

## G. Instructor Progress Review

- [ ] Assigned learner list.
- [ ] Learner progress view.
- [ ] Lesson history.
- [ ] Pending feedback list.
- [ ] Skill assessment history.
- [ ] Improvement recommendations.
- [ ] Readiness assessment.
- [ ] Access restrictions.

## H. Parent/Guardian Access

- [ ] Guardian account relationship.
- [ ] Access approval.
- [ ] Learner-specific access.
- [ ] View lesson progress.
- [ ] View permitted feedback.
- [ ] View skill progress.
- [ ] View theory results.
- [ ] View recommendations.
- [ ] Revoke access.
- [ ] Enforce privacy permissions.
- [ ] Record access changes in audit history.

## I. Driving Test Readiness

- [ ] Readiness assessment page.
- [ ] Practical training review.
- [ ] Skill assessment review.
- [ ] Theory performance review.
- [ ] Safety criteria review.
- [ ] Instructor recommendation.
- [ ] Readiness status.
- [ ] Additional practice requirements.
- [ ] Historical readiness records.
- [ ] Reassessment support.
- [ ] No automatic readiness based only on lesson completion.

## J. Technical Quality

- [ ] V1 functionality still works.
- [ ] V2 functionality still works.
- [ ] Database migrations work.
- [ ] FastAPI endpoints work.
- [ ] Authentication works.
- [ ] Role-based access works.
- [ ] Learner data privacy works.
- [ ] Backend tests pass.
- [ ] Frontend tests pass.
- [ ] End-to-end tests pass.
- [ ] Docker setup works.
- [ ] No critical frontend errors.
- [ ] No critical backend errors.
- [ ] No duplicate database records caused by repeated requests.

---

# 14. FEATURES THAT MUST NOT BE IMPLEMENTED IN V3

Keep the scope focused on training and progress.

Do not implement the following complete modules:

- Learner enquiry registration.
- Learner enrollment management.
- Full scheduling and booking management.
- Instructor availability management.
- Vehicle allocation management.
- Licence application management.
- Learner licence issue and expiry tracking.
- RTO appointment booking.
- Official driving test booking.
- Official RTO result management.
- Vehicle servicing and maintenance management.
- Traffic fine management.
- Complete payment management.
- GST invoices.
- Instructor payroll.
- Financial analytics.

These features belong to V1, V2, V4, V5, and V6.

Do not duplicate their existing functionality.

---

# 15. DEVELOPMENT ORDER

Implement V3 in the following sequence.

## PHASE 1 — Project Inspection and Integration Planning

- Inspect V1 and V2.
- Identify existing lesson and enrollment models.
- Identify completed lesson records.
- Inspect role-based permissions.
- Plan database relationships.
- Identify reusable frontend components.

## PHASE 2 — Lesson History and Feedback

- Connect completed lessons from V2.
- Build lesson history.
- Build instructor feedback forms.
- Implement draft and submitted states.
- Implement feedback history.
- Add permission validation.

## PHASE 3 — Skill Assessment

- Create configurable skill categories.
- Create skill templates.
- Implement individual skill ratings.
- Implement assessment history.
- Implement reassessment.
- Connect assessments with lesson feedback.

## PHASE 4 — Learner Progress Dashboard

- Implement progress APIs.
- Calculate lesson completion.
- Calculate skill assessment summaries.
- Display instructor feedback.
- Display recommendations.
- Build progress charts.

## PHASE 5 — Online Theory Practice Tests

- Implement question management.
- Implement practice test configuration.
- Implement learner test interface.
- Implement test submission.
- Implement backend score calculation.
- Implement test history.

## PHASE 6 — Instructor Review and Guardian Access

- Build instructor progress dashboard.
- Build assigned learner view.
- Implement guardian account access where supported.
- Implement permission management.
- Test learner privacy.

## PHASE 7 — Driving Test Readiness

- Build readiness assessment.
- Connect lesson and skill summaries.
- Connect theory results.
- Implement instructor recommendation.
- Implement historical assessments.

## PHASE 8 — Testing and Final Verification

- Run migrations.
- Run backend tests.
- Run frontend tests.
- Run end-to-end tests.
- Fix errors.
- Verify V1 and V2 integration.
- Verify all applicable acceptance checklist items.

Do not move forward while critical issues remain in the current phase.

---

# 16. FINAL VERIFICATION AND DELIVERY

After implementation, verify the complete application.

### Application verification

- Start the frontend.
- Start the FastAPI backend.
- Start PostgreSQL and Redis.
- Run database migrations.
- Confirm API connectivity.
- Confirm authentication.
- Confirm lesson history integration.
- Confirm instructor feedback submission.
- Confirm skill assessment.
- Confirm learner progress calculations.
- Confirm theory practice tests.
- Confirm test result calculation.
- Confirm instructor access.
- Confirm learner access.
- Confirm guardian access where implemented.
- Confirm readiness assessment.

### Existing system verification

Ensure that:

- V1 learner registration still works.
- V1 learner profiles still work.
- V1 enrollment information remains intact.
- V2 bookings still work.
- V2 instructor assignments remain intact.
- V2 vehicle assignments remain intact.
- V2 completed lesson records remain accessible.
- Existing authentication still works.

### Final implementation report

After completing V3, provide:

1. Features successfully implemented.
2. Features remaining incomplete.
3. Database tables created or modified.
4. API endpoints added or modified.
5. Frontend pages and components created.
6. Existing V1/V2 components reused.
7. Tests executed and results.
8. Bugs discovered and fixed.
9. Environment variables required.
10. Commands to run the complete application.
11. External integrations requiring credentials.
12. Acceptance checklist with actual implementation status.

Use these statuses:

- Implemented and tested.
- Implemented but not fully tested.
- Not implemented.
- Blocked by missing configuration.

Do not report an untested feature as working.

---

# FINAL DEVELOPMENT INSTRUCTION

Build V3 as a complete, production-minded Training Management and Learner Progress Tracking module.

The most important priorities are:

1. Accurate lesson history integration with V2.
2. Reliable instructor feedback submission.
3. Structured practical driving skill assessments.
4. Accurate learner progress tracking.
5. Functional online theory practice tests.
6. Clear instructor recommendations.
7. Secure parent/guardian progress access.
8. Meaningful driving test readiness assessments.
9. Readable and maintainable code.
10. Complete integration with V1 and V2.

The final application must allow FirstGear Driving School to understand exactly how each learner is progressing, what skills they have mastered, what skills need improvement, and whether the instructor considers them ready for further evaluation.

Do not stop after creating the frontend.

Complete the database, FastAPI backend, frontend integration, business rules, role permissions, validation, and tests.

Do not break existing V1 or V2 functionality.

Do not use fabricated progress data.

Do not declare V3 complete until the acceptance checklist has been verified.
