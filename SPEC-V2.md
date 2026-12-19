## VERSION 2 — SCHEDULING MANAGEMENT SYSTEM

### FirstGear Driving School Management System

---

## 1. PROJECT OBJECTIVE

Continue developing the existing **FirstGear Driving School Management System** by implementing **Version 2 – Scheduling Management**.

The objective is to build a complete, reliable, easy-to-use scheduling system that allows the driving school office to manage:

- Driving lesson bookings.
- Learner schedules.
- Instructor availability.
- Vehicle availability.
- Course-based lesson allocation.
- Pickup preferences.
- Special instructor preferences.
- Booking conflicts and double-booking prevention.
- Lesson cancellations and rescheduling.
- Lesson limits and remaining lesson counts.
- Extra lesson tracking and billing records.
- Automated booking reminders.
- Live timetable updates.

The system must be suitable for a real driving school, not just a visual demonstration.

**IMPORTANT:** Do not create a separate application. Inspect the existing project and integrate V2 into the current V1 Learner Management System.

---

# 2. STRICT DEVELOPMENT INSTRUCTIONS

Before making any changes:

1. Inspect the complete existing repository.
2. Understand the current folder structure and architecture.
3. Identify the existing V1 Learner Management modules.
4. Inspect the database models, API endpoints, authentication, roles, and frontend components.
5. Identify reusable components and services.
6. Check whether the current application is working before modifying it.

### Mandatory rules

- Do not delete or unnecessarily rewrite existing V1 code.
- Do not replace the existing technology stack.
- Do not create duplicate learner, instructor, course, or authentication systems.
- Reuse existing database relationships wherever possible.
- Follow the existing naming conventions and coding style.
- Keep frontend and backend responsibilities separate.
- Do not implement fake buttons or non-functional UI elements.
- Every form, button, calendar interaction, and action must work.
- Do not use static sample data as a replacement for backend functionality.
- Do not hardcode important business rules throughout the application.
- Do not mark any feature as complete unless it has been implemented and tested.

If an existing implementation conflicts with this specification, inspect it carefully and make the smallest safe changes required.

---

# 3. TECHNOLOGY STACK

Use the following technology stack without unnecessary substitutions.

## Frontend

- React.js with Next.js
- TypeScript
- Tailwind CSS
- TanStack Query for API/server state
- Zustand for UI state
- FullCalendar for scheduling and timetable management
- React Hook Form for forms
- Zod for frontend validation
- Axios for API communication
- WebSocket client for live schedule updates
- Lucide React for icons

## Backend

- Python
- FastAPI
- SQLAlchemy ORM
- Alembic for database migrations
- Pydantic for request and response validation
- JWT authentication
- Role-based access control
- Background jobs using Celery or APScheduler

## Database and infrastructure

- PostgreSQL as the primary database
- Redis for caching, temporary slot locks, and background jobs
- S3-compatible private object storage if existing V1 document storage is needed
- WebSocket using FastAPI
- Docker and Docker Compose

## Testing and quality

- Pytest for backend testing
- Vitest for frontend unit tests
- Playwright for end-to-end testing
- GitHub Actions for CI

Do not introduce additional frameworks unless absolutely necessary.

---

# 4. EXISTING V1 INTEGRATION

V2 must work directly with the existing V1 modules.

Reuse the following existing V1 information:

### Learner Management

- Learner ID
- Full name
- Phone number
- Email address
- Address
- Enrollment status
- Selected course
- Course start date
- Course completion status
- Pickup address, if already collected
- Special preferences, if already collected

### Course Management

Use the existing course records and their lesson requirements.

The system must support the following FirstGear courses:

| Course        |             Fee | Lesson requirement           |
| ------------- | --------------: | ---------------------------- |
| Two-Wheeler   |          ₹3,500 | 10 lessons × 30 minutes      |
| Car Learner   |          ₹7,500 | 20 lessons × 45 minutes      |
| Car + Licence |         ₹10,500 | Same 20 lessons × 45 minutes |
| Refresher     | ₹700 per lesson | 1-hour lesson                |

Course data must come from the database, not hardcoded frontend values.

The lesson duration and lesson allowance must be configurable through course settings.

### User Roles

Reuse the existing V1 authentication and role system:

- Owner
- Office Staff
- Instructor
- Learner

Do not create a second login system.

---

# 5. V2 CORE MODULES

Implement the following scheduling modules.

## MODULE 1 — INSTRUCTOR MANAGEMENT AND AVAILABILITY

Create a complete instructor scheduling system.

Each instructor should have:

- Instructor ID
- Full name
- Contact number
- Email
- Assigned vehicle types
- Available days
- Working hours
- Break times
- Weekly availability
- Leave dates
- Active/inactive status

### Required functionality

1. Office staff must be able to view all instructors.
2. Add, edit, and deactivate instructors according to permissions.
3. Set instructor working hours.
4. Set weekly working days.
5. Add breaks and unavailable periods.
6. Record instructor leave.
7. View an instructor's daily and weekly schedule.
8. Identify available instructors for a selected time slot.
9. Prevent an instructor from receiving overlapping bookings.
10. Allow authorised office staff to change an instructor assignment.

### Availability rules

- An instructor cannot have two overlapping lessons.
- A lesson cannot be booked during a break.
- A lesson cannot be booked during approved leave.
- The lesson must fit within the instructor's working hours.
- The instructor must be qualified for the selected vehicle/course type.

Display availability clearly in the calendar.

---

## MODULE 2 — VEHICLE MANAGEMENT AND AVAILABILITY

Integrate scheduling with the existing vehicle records, or create a reusable vehicle module if one does not exist.

The driving school currently operates:

- 12 dual-control cars.
- 6 scooters.

Each vehicle should contain:

- Vehicle ID
- Registration number
- Vehicle type
- Manufacturer/model
- Transmission type, where applicable
- Assigned instructor, if applicable
- Availability status
- Current operational status
- Notes

### Vehicle statuses

- Available
- Booked
- Under Maintenance
- Out of Service
- Inactive

### Required functionality

1. View all vehicles.
2. Add and edit vehicle information.
3. Set vehicle availability.
4. Mark vehicles unavailable.
5. View vehicle-wise schedules.
6. Identify available vehicles for a requested slot.
7. Prevent overlapping vehicle bookings.
8. Prevent booking vehicles marked as unavailable.
9. Allow office staff to reassign a vehicle when necessary.
10. Display vehicle status clearly.

### Vehicle scheduling rules

- A vehicle cannot be assigned to two overlapping lessons.
- A vehicle under maintenance cannot be booked.
- A vehicle marked out of service cannot be booked.
- Vehicle type must match the learner's course.
- Vehicle availability must cover the entire lesson duration.

Do not implement full fleet maintenance management in V2. That belongs to V5. V2 only needs the availability and scheduling information required to prevent invalid bookings.

---

## MODULE 3 — CENTRAL SCHEDULING CALENDAR

This is the main feature of V2.

Build a central calendar that connects:

- Learners
- Instructors
- Vehicles
- Courses
- Bookings
- Lesson durations

Use FullCalendar for the scheduling interface.

### Calendar views

Provide:

1. Daily view
2. Weekly view
3. Monthly view
4. Instructor-wise view
5. Vehicle-wise view
6. Learner-wise booking history

### Calendar functionality

- Display all scheduled lessons.
- Show lesson start and end times.
- Display learner names.
- Display instructor names.
- Display assigned vehicles.
- Display course types.
- Display booking status.
- Use distinguishable status indicators.
- Filter by instructor.
- Filter by vehicle.
- Filter by course.
- Filter by booking status.
- Search for a learner.
- Click a booking to view its details.
- Create a booking from an available calendar slot.
- Edit or reschedule a booking.
- Cancel a booking according to permissions.
- Refresh the timetable when a booking changes.

### Calendar interaction

When office staff click an available time slot:

1. Open the booking creation form.
2. Select an enrolled learner.
3. Retrieve the learner's course.
4. Retrieve the required lesson duration.
5. Find available instructors.
6. Find suitable available vehicles.
7. Show valid scheduling options.
8. Allow the staff member to confirm the booking.
9. Save the booking in PostgreSQL.
10. Update the calendar immediately.

Do not allow a calendar event to be saved without a valid learner, instructor, vehicle, and time slot.

---

## MODULE 4 — LESSON BOOKING MANAGEMENT

Build a complete booking workflow.

### Booking form fields

- Booking ID (automatically generated)
- Learner
- Course
- Instructor
- Vehicle
- Lesson date
- Start time
- End time (calculated automatically)
- Lesson duration
- Pickup location
- Special instructions
- Booking status
- Created by
- Creation timestamp

### Booking statuses

- Scheduled
- Confirmed
- Completed
- Cancelled
- Rescheduled
- No-show

### Booking workflow

1. Office staff select a learner.
2. The system retrieves the learner's active enrollment.
3. The system retrieves the course lesson duration.
4. Office staff select a date.
5. The system checks instructor availability.
6. The system checks vehicle availability.
7. The system checks the learner's existing bookings.
8. The system displays valid available slots.
9. Staff select an available slot.
10. The system validates the booking again.
11. The booking is saved.
12. The learner's remaining lesson count is updated appropriately.
13. The timetable is updated.
14. A confirmation notification is scheduled.

The system must not assume a slot is still available just because it appeared available when the calendar was opened. Revalidate immediately before saving.

---

## MODULE 5 — DOUBLE-BOOKING PREVENTION

This is a critical requirement.

The system must prevent:

- One instructor being assigned to two learners at the same time.
- One vehicle being assigned to two lessons at the same time.
- One learner receiving overlapping lessons.
- Booking during instructor breaks.
- Booking during instructor leave.
- Booking outside working hours.
- Booking a vehicle that is unavailable.
- Booking a lesson longer than the available time window.

### Backend validation

Implement scheduling conflict validation in the backend.

Use:

- PostgreSQL transactions.
- Appropriate database constraints.
- PostgreSQL range types and exclusion constraints where suitable.
- SQLAlchemy transaction handling.
- Redis temporary locks only where needed to coordinate concurrent booking attempts.

Do not depend only on frontend validation.

### Important concurrency requirement

Two office staff members may attempt to book the same slot simultaneously.

The system must ensure that only one valid booking succeeds.

If a conflict occurs:

- Reject the second booking.
- Return a clear HTTP error response.
- Explain which resource is unavailable.
- Ask the user to select another slot.
- Do not create a partial booking.

Use database-level protection as the final source of truth.

---

## MODULE 6 — LEARNER SCHEDULING PREFERENCES

Allow the office team to consider learner preferences while scheduling.

Support:

- Preferred days
- Preferred time ranges
- Pickup location
- Preferred instructor gender, where requested
- Special scheduling notes

### Important rules

1. Preferences should be considered when showing available slots.
2. Preferences must not override instructor or vehicle availability.
3. If a preferred slot is unavailable, show alternative options.
4. Special preferences must be handled respectfully and privately.
5. Only authorised staff should be able to view or edit sensitive preference information.

### Woman instructor preference

Allow learners to request a woman instructor.

If requested:

- Display suitable available instructors.
- Do not assign a different instructor without authorised staff handling the exception.
- Clearly indicate when no suitable instructor is available.
- Allow office staff to discuss alternatives with the learner.

Do not automatically ignore this preference.

---

## MODULE 7 — LESSON COUNTERS AND COURSE LIMITS

Connect bookings with the learner's active enrollment.

For every enrollment, track:

- Total lessons included
- Completed lessons
- Upcoming lessons
- Remaining lessons
- Cancelled lessons
- No-show lessons
- Extra lessons

### Course rules

Two-Wheeler:

- 10 lessons
- 30 minutes per lesson

Car Learner:

- 20 lessons
- 45 minutes per lesson

Car + Licence:

- 20 lessons
- 45 minutes per lesson

Refresher:

- 1 hour per lesson
- ₹700 per lesson

These values must come from the configured course records.

### Lesson counting rules

- A lesson should count as completed only after it is marked completed.
- A scheduled lesson must not be counted as completed.
- A cancelled lesson must follow the cancellation policy.
- A rescheduled lesson must not accidentally count twice.
- A no-show must be recorded separately.
- Extra lessons must be identified separately from included lessons.
- The remaining lesson count must be calculated from reliable lesson records.

Do not decrement lesson balances merely because a booking was created.

Use a clear lesson accounting approach so that bookings, cancellations, completions, and extra lessons cannot create inconsistent totals.

---

## MODULE 8 — CANCELLATION AND RESCHEDULING

Implement cancellation and rescheduling workflows.

### Cancellation policy

The driving school requires a rule that cancellations made less than 3 hours before the scheduled lesson count as used lessons.

Implement this as a configurable policy.

Default policy:

- Cancellation at least 3 hours before the lesson: do not count as a used lesson.
- Cancellation less than 3 hours before the lesson: count as used according to school policy.
- No-show: record separately and apply the configured school policy.

### Required cancellation information

- Booking ID
- Learner
- Original date and time
- Cancellation timestamp
- Cancellation reason
- Cancelled by
- Whether the cancellation counts as a used lesson
- Any applicable extra charge or lesson deduction record

### Rescheduling workflow

1. Open an existing booking.
2. Select reschedule.
3. Show available dates and times.
4. Recheck instructor availability.
5. Recheck vehicle availability.
6. Recheck learner availability.
7. Confirm the new slot.
8. Save the new schedule.
9. Preserve the original booking history.
10. Update the calendar.
11. Send the relevant notification.

Do not delete the original booking history when rescheduling.

---

## MODULE 9 — EXTRA LESSON MANAGEMENT

Support learners who need additional driving practice beyond their included course lessons.

### Required functionality

- View remaining included lessons.
- Identify when the included lesson limit is reached.
- Allow authorised staff to schedule extra lessons.
- Mark lessons as included or extra.
- Record extra lesson price.
- Record extra lesson status.
- Link the extra lesson to the learner's enrollment.
- Maintain an extra lesson history.

For Refresher lessons, use the configured ₹700 per lesson default price.

For other courses, allow the owner to configure extra lesson pricing.

Do not build the complete payment or accounting system here. Store the required billing reference and amount for V6 Finance integration.

---

## MODULE 10 — AUTOMATED REMINDERS AND NOTIFICATIONS

Implement a background notification system.

Notifications should be triggered when:

- A new lesson is booked.
- A booking is confirmed.
- A lesson is rescheduled.
- A lesson is cancelled.
- A lesson reminder is due.

### Reminder schedule

Make reminder timings configurable.

Use sensible defaults such as:

- 24 hours before the lesson.
- 2 hours before the lesson.

### Notification channels

- Email
- WhatsApp, if an approved WhatsApp API integration is configured.
- SMS, if an SMS provider is configured.
- In-app notifications.

### Notification requirements

- Use background jobs.
- Do not block the booking API while sending notifications.
- Track notification status.
- Record failures.
- Retry temporary failures safely.
- Avoid sending duplicate reminders.
- Keep message templates editable.

If external API credentials are not configured, implement the notification service interface and a development-safe mock provider. Clearly identify that external delivery is not active. Never claim a message was sent when it was not.

---

## MODULE 11 — REAL-TIME TIMETABLE UPDATES

Use FastAPI WebSockets to keep the timetable updated.

When a booking is:

- Created
- Updated
- Cancelled
- Rescheduled
- Reassigned

The relevant connected calendar views should receive an update.

### Requirements

- Authenticate WebSocket connections.
- Restrict updates according to user permissions.
- Avoid exposing learner information to unauthorised users.
- Handle disconnections.
- Reconnect safely.
- Refetch authoritative data after reconnection.

PostgreSQL remains the source of truth. WebSocket events are notifications of changes, not the permanent booking record.

---

# 6. USER INTERFACE REQUIREMENTS

Build a clean, professional, responsive interface.

The system should be understandable to office staff who may not have technical knowledge.

Do not overload the interface with unnecessary information.

## A. Scheduling Dashboard

Display:

- Today's scheduled lessons
- Upcoming lessons
- Available instructors
- Available vehicles
- Pending confirmations
- Cancelled lessons
- Rescheduled lessons
- Scheduling conflicts requiring attention

Use clear summary cards and a practical calendar.

## B. Calendar Page

The calendar must be the main working area.

Include:

- Day/week/month views
- Instructor filter
- Vehicle filter
- Course filter
- Learner search
- Booking status filter
- Create booking action

## C. Booking Details

When opening a booking, show:

- Learner details
- Course information
- Instructor
- Vehicle
- Lesson date and time
- Pickup location
- Booking status
- Cancellation history
- Rescheduling history
- Lesson count information

Provide appropriate actions according to the user's role.

## D. Instructor Availability Page

Show:

- Instructor list
- Working hours
- Weekly availability
- Breaks
- Leave dates
- Upcoming lessons

## E. Vehicle Availability Page

Show:

- Vehicle list
- Vehicle type
- Registration number
- Current status
- Upcoming bookings
- Unavailable periods

## F. Learner Schedule Page

Within the existing learner profile, add a Scheduling section.

Show:

- Upcoming lessons
- Completed lessons
- Cancelled lessons
- Rescheduled lessons
- Remaining lesson balance
- Extra lessons
- Lesson history

Learners should only see their own schedules.

---

# 7. ROLE-BASED ACCESS CONTROL

Integrate with existing V1 roles.

| Feature                | Owner | Office Staff | Instructor               | Learner      |
| ---------------------- | ----- | ------------ | ------------------------ | ------------ |
| View all schedules     | Yes   | Yes          | Limited                  | No           |
| Create bookings        | Yes   | Yes          | No                       | No           |
| Edit bookings          | Yes   | Yes          | Limited                  | No           |
| Cancel bookings        | Yes   | Yes          | Limited                  | Request only |
| Manage instructors     | Yes   | As permitted | No                       | No           |
| Manage vehicles        | Yes   | As permitted | No                       | No           |
| View own schedule      | Yes   | Yes          | Yes                      | Yes          |
| View learner schedules | Yes   | Yes          | Assigned learners        | Own only     |
| Change availability    | Yes   | As permitted | Own availability request | No           |
| View lesson balance    | Yes   | Yes          | Assigned learners        | Own only     |

Enforce permissions in the backend, not just by hiding frontend buttons.

An instructor should only access the learner and booking information needed for their assigned lessons.

Learners must not be able to access another learner's booking records by changing an ID in the URL or API request.

---

# 8. DATABASE DESIGN

Inspect the existing V1 database before creating new tables.

Reuse existing entities where possible.

Implement or extend the following entities.

### Instructor

- id
- user_id
- full_name
- contact_number
- email
- qualification
- active_status
- created_at
- updated_at

### InstructorAvailability

- id
- instructor_id
- weekday
- start_time
- end_time
- availability_status

### InstructorBreak

- id
- instructor_id
- start_time
- end_time
- reason

### InstructorLeave

- id
- instructor_id
- start_datetime
- end_datetime
- reason
- approval_status

### Vehicle

- id
- registration_number
- vehicle_type
- model
- transmission_type
- availability_status
- operational_status
- created_at
- updated_at

### Booking

- id
- learner_id
- enrollment_id
- instructor_id
- vehicle_id
- start_datetime
- end_datetime
- lesson_duration
- pickup_location
- special_instructions
- booking_status
- lesson_type
- created_by
- created_at
- updated_at

### BookingHistory

- id
- booking_id
- previous_start_datetime
- previous_end_datetime
- new_start_datetime
- new_end_datetime
- action_type
- reason
- changed_by
- created_at

### LearnerSchedulingPreference

- id
- learner_id
- preferred_days
- preferred_time_ranges
- pickup_location
- preferred_instructor_gender
- special_notes

### LessonUsage

- id
- booking_id
- enrollment_id
- lesson_type
- usage_status
- counts_as_used
- recorded_at
- recorded_by

### ExtraLesson

- id
- learner_id
- enrollment_id
- booking_id
- price
- payment_reference
- status
- created_at

### Notification

- id
- booking_id
- recipient_id
- notification_type
- channel
- scheduled_at
- sent_at
- delivery_status
- retry_count
- error_message

Use proper foreign keys, indexes, timestamps, constraints, and relationships.

Use timezone-aware timestamps. Configure the application's timezone consistently with the driving school's operating location, while storing timestamps in UTC in the database.

For recurring availability, store the weekday and local working hours. Do not create permanent calendar bookings for every future available slot.

Use Alembic migrations. Never modify production database tables manually.

---

# 9. BACKEND API REQUIREMENTS

Use clean FastAPI routers and service layers.

Suggested API structure:

### Instructor APIs

- GET /api/v1/instructors
- POST /api/v1/instructors
- GET /api/v1/instructors/{instructor_id}
- PATCH /api/v1/instructors/{instructor_id}
- GET /api/v1/instructors/{instructor_id}/availability
- PUT /api/v1/instructors/{instructor_id}/availability
- POST /api/v1/instructors/{instructor_id}/leave

### Vehicle APIs

- GET /api/v1/vehicles
- POST /api/v1/vehicles
- GET /api/v1/vehicles/{vehicle_id}
- PATCH /api/v1/vehicles/{vehicle_id}
- PATCH /api/v1/vehicles/{vehicle_id}/status

### Booking APIs

- GET /api/v1/bookings
- POST /api/v1/bookings
- GET /api/v1/bookings/{booking_id}
- PATCH /api/v1/bookings/{booking_id}
- POST /api/v1/bookings/{booking_id}/cancel
- POST /api/v1/bookings/{booking_id}/reschedule
- GET /api/v1/bookings/{booking_id}/history

### Availability APIs

- GET /api/v1/availability
- GET /api/v1/availability/instructors
- GET /api/v1/availability/vehicles
- GET /api/v1/availability/slots

### Learner scheduling APIs

- GET /api/v1/learners/{learner_id}/schedule
- GET /api/v1/learners/{learner_id}/lesson-balance
- GET /api/v1/learners/{learner_id}/preferences
- PUT /api/v1/learners/{learner_id}/preferences

### Lesson APIs

- GET /api/v1/lessons
- POST /api/v1/lessons/{booking_id}/complete
- POST /api/v1/lessons/{booking_id}/no-show
- GET /api/v1/learners/{learner_id}/lessons

### Notification APIs

- GET /api/v1/notifications
- PATCH /api/v1/notifications/{notification_id}

These are suggested API paths. Adapt them to the existing project's routing conventions if necessary.

All endpoints must include:

- Authentication
- Role-based permissions
- Pydantic validation
- Appropriate HTTP status codes
- Consistent error responses
- Structured logging

Do not put database queries, scheduling rules, and permission logic directly inside route functions.

---

# 10. CODE ORGANISATION AND READABILITY

Code readability is a major requirement.

Write the project so that a junior developer can understand, modify, and maintain it.

### Backend structure

Use a structure similar to:

backend/
app/
main.py
core/
config.py
security.py
permissions.py
database.py
models/
instructor.py
vehicle.py
booking.py
availability.py
lesson_usage.py
notification.py
schemas/
instructor.py
vehicle.py
booking.py
availability.py
lesson.py
api/
v1/
routes/
instructors.py
vehicles.py
bookings.py
availability.py
lessons.py
notifications.py
services/
booking_service.py
availability_service.py
conflict_service.py
lesson_service.py
notification_service.py
repositories/
booking_repository.py
instructor_repository.py
vehicle_repository.py
workers/
reminder_worker.py
websocket/
schedule_events.py
tests/

### Frontend structure

Use a structure similar to:

frontend/
src/
app/
dashboard/
scheduling/
instructors/
vehicles/
learners/
components/
calendar/
booking/
availability/
dashboard/
common/
features/
scheduling/
instructors/
vehicles/
lessons/
hooks/
services/
schemas/
stores/
types/
utils/

Adapt these structures to the current repository instead of blindly duplicating folders.

### Coding standards

- Use descriptive variable and function names.
- Use TypeScript types instead of unnecessary `any`.
- Use Pydantic schemas for API inputs and outputs.
- Keep functions small and focused.
- Separate database access from business logic.
- Avoid duplicate code.
- Add comments only when they explain non-obvious logic.
- Use consistent naming conventions.
- Keep configuration in environment variables.
- Add docstrings to important service functions.
- Keep error messages understandable.
- Use reusable UI components.
- Keep API response formats consistent.

A developer should be able to understand what a function does from its name and parameters.

---

# 11. SCHEDULING VALIDATION AND BUSINESS RULES

Implement these rules centrally in the backend.

1. A learner must have a valid active enrollment to book an included course lesson.
2. The selected course determines the default lesson duration.
3. The learner cannot have overlapping bookings.
4. An instructor cannot have overlapping bookings.
5. A vehicle cannot have overlapping bookings.
6. The instructor must be available for the full lesson duration.
7. The vehicle must be available for the full lesson duration.
8. The instructor must be suitable for the course or vehicle type.
9. A vehicle must be suitable for the course type.
10. An unavailable or inactive vehicle cannot be booked.
11. An instructor on approved leave cannot be booked.
12. A lesson cannot be booked outside the configured working hours.
13. A rescheduled booking must pass all validation again.
14. Cancelled bookings must not occupy future timetable slots.
15. Historical booking records must be preserved.
16. Completed lessons must be recorded only once.
17. A booking must not consume a lesson balance merely because it was created.
18. Cancellation under the three-hour threshold must follow the configured policy.
19. Extra lessons must be clearly identified.
20. All scheduling timestamps must be handled consistently with the configured timezone.

Make the rules configurable where the school may reasonably change its policy.

---

# 12. TESTING REQUIREMENTS

Do not finish V2 without testing the real workflows.

## Backend tests

Test:

- Instructor creation and editing.
- Instructor availability.
- Instructor breaks.
- Instructor leave.
- Vehicle creation and status.
- Valid booking creation.
- Invalid booking rejection.
- Learner overlap prevention.
- Instructor overlap prevention.
- Vehicle overlap prevention.
- Booking during breaks.
- Booking during leave.
- Booking outside working hours.
- Course-based lesson duration.
- Cancellation before three hours.
- Cancellation under three hours.
- Rescheduling.
- Extra lessons.
- Lesson balance updates.
- Role-based access.
- Concurrent booking attempts.
- Notification scheduling.

## Frontend tests

Test:

- Calendar rendering.
- Day/week/month views.
- Filtering.
- Learner search.
- Booking creation.
- Booking detail view.
- Rescheduling.
- Cancellation.
- Validation errors.
- Responsive layouts.
- Role-based visibility.

## End-to-end test

Use Playwright to perform this complete journey:

1. Log in as office staff.
2. Open the scheduling dashboard.
3. Select an existing enrolled learner from V1.
4. Open the calendar.
5. Select a date and time.
6. View available instructors.
7. View available vehicles.
8. Select a valid instructor and vehicle.
9. Create the booking.
10. Verify that the booking appears in the calendar.
11. Open the learner profile.
12. Verify that the lesson appears in the learner schedule.
13. Reschedule the booking.
14. Verify the old slot is released.
15. Verify the new slot is occupied.
16. Cancel another booking.
17. Verify the cancellation history.
18. Verify lesson balance and usage records.
19. Attempt a double booking.
20. Confirm that the backend rejects the conflicting booking.

---

# 13. REQUIRED ACCEPTANCE CHECKLIST

Do not declare V2 complete until every applicable item below has been implemented and verified.

## Instructor Management

- [ ] Instructor list
- [ ] Add instructor
- [ ] Edit instructor
- [ ] Set working days
- [ ] Set working hours
- [ ] Configure breaks
- [ ] Record leave
- [ ] View instructor schedule
- [ ] Prevent instructor double-booking

## Vehicle Management

- [ ] Vehicle list
- [ ] Add vehicle
- [ ] Edit vehicle
- [ ] Set vehicle type
- [ ] Set vehicle availability
- [ ] Mark vehicle under maintenance or unavailable
- [ ] View vehicle schedule
- [ ] Prevent vehicle double-booking

## Calendar Management

- [ ] Daily calendar
- [ ] Weekly calendar
- [ ] Monthly calendar
- [ ] Instructor-wise calendar
- [ ] Vehicle-wise calendar
- [ ] Learner-wise schedule
- [ ] Calendar filters
- [ ] Learner search
- [ ] Booking detail view
- [ ] Live calendar updates

## Lesson Booking

- [ ] Create lesson booking
- [ ] Select enrolled learner
- [ ] Retrieve active course
- [ ] Calculate lesson duration
- [ ] Select available instructor
- [ ] Select available vehicle
- [ ] Add pickup location
- [ ] Add special instructions
- [ ] Confirm booking
- [ ] Edit booking
- [ ] View booking history

## Scheduling Preferences

- [ ] Preferred days
- [ ] Preferred time ranges
- [ ] Pickup preferences
- [ ] Woman instructor preference
- [ ] Alternative slot suggestions
- [ ] Privacy and role-based access

## Conflict Prevention

- [ ] Learner overlap prevention
- [ ] Instructor overlap prevention
- [ ] Vehicle overlap prevention
- [ ] Break-time validation
- [ ] Leave-time validation
- [ ] Working-hour validation
- [ ] Vehicle-status validation
- [ ] Concurrent booking protection
- [ ] Database-level conflict protection

## Cancellation and Rescheduling

- [ ] Cancel booking
- [ ] Record cancellation reason
- [ ] Apply three-hour cancellation policy
- [ ] Record no-show
- [ ] Reschedule booking
- [ ] Preserve booking history
- [ ] Release old slot
- [ ] Reserve new slot

## Lesson Tracking

- [ ] Total lesson allowance
- [ ] Completed lesson count
- [ ] Upcoming lesson count
- [ ] Remaining lesson count
- [ ] Cancelled lesson tracking
- [ ] No-show tracking
- [ ] Extra lesson tracking
- [ ] Refresher lesson pricing reference

## Notifications

- [ ] Booking confirmation
- [ ] Booking reminder
- [ ] Cancellation notification
- [ ] Rescheduling notification
- [ ] Notification history
- [ ] Retry failed notifications
- [ ] Prevent duplicate notifications

## Technical Quality

- [ ] Existing V1 features still work
- [ ] Database migrations work
- [ ] API validation works
- [ ] Authentication works
- [ ] Role-based permissions work
- [ ] WebSocket updates work
- [ ] Backend tests pass
- [ ] Frontend tests pass
- [ ] End-to-end tests pass
- [ ] Docker setup works
- [ ] No critical console errors
- [ ] No critical backend errors

---

# 14. FEATURES THAT MUST NOT BE IMPLEMENTED IN V2

Keep the scope focused.

Do not implement the following full modules yet:

- Instructor performance evaluation.
- Driving skill assessment.
- Lesson feedback and detailed training progress.
- Online theory examination.
- Learner licence application automation.
- RTO appointment management.
- Driving test result management.
- Full vehicle maintenance management.
- Traffic fine management.
- Full accounting and revenue analytics.
- Instructor payroll.
- GST invoice generation.

These belong to later project versions.

However, design V2 database relationships and APIs so these future modules can integrate without requiring a complete rewrite.

---

# 15. DEVELOPMENT ORDER

Implement the modules in this order.

### Phase 1 — Project Inspection and Database

- Inspect V1.
- Identify reusable models.
- Plan database changes.
- Create Alembic migrations.
- Confirm that V1 still works.

### Phase 2 — Instructor and Vehicle Availability

- Implement instructor availability.
- Implement breaks and leave.
- Implement vehicle availability.
- Add validation services.

### Phase 3 — Scheduling Backend

- Implement booking APIs.
- Implement availability search.
- Implement conflict prevention.
- Implement booking history.
- Implement transactions and concurrency protection.

### Phase 4 — Scheduling Frontend

- Build scheduling dashboard.
- Integrate FullCalendar.
- Add booking creation.
- Add booking detail view.
- Add filters and search.
- Add instructor and vehicle views.

### Phase 5 — Lesson and Preference Integration

- Connect booking to V1 enrollment.
- Implement lesson duration calculation.
- Implement lesson balances.
- Add learner preferences.
- Implement cancellation and rescheduling.
- Implement extra lesson tracking.

### Phase 6 — Notifications and Realtime

- Implement background reminders.
- Implement notification history.
- Implement WebSocket updates.
- Test reconnection and duplicate-event handling.

### Phase 7 — Testing and Verification

- Run all migrations.
- Run backend tests.
- Run frontend tests.
- Run end-to-end tests.
- Fix errors.
- Verify V1 integration.
- Verify all checklist items.

Do not move to the next phase while critical errors remain in the current phase.

---

# 16. FINAL VERIFICATION AND DELIVERY

After implementation, perform a complete project verification.

### Verify the application

- Start the frontend.
- Start the FastAPI backend.
- Start PostgreSQL and Redis.
- Run database migrations.
- Confirm API connectivity.
- Confirm authentication.
- Confirm calendar functionality.
- Confirm booking creation.
- Confirm booking cancellation.
- Confirm rescheduling.
- Confirm double-booking prevention.
- Confirm lesson counters.
- Confirm notification scheduling.
- Confirm role-based access.

### Verify the existing V1

Ensure that:

- Learner registration still works.
- Enquiry management still works.
- Trial lesson records remain available.
- Course selection still works.
- Enrollment records remain intact.
- Learner documents remain accessible.
- Existing users can log in.

### Final report

At the end, provide:

1. Features successfully implemented.
2. Features that remain incomplete.
3. Database tables created or modified.
4. API endpoints added or modified.
5. Frontend pages and components created.
6. Tests executed and their results.
7. Bugs discovered and fixed.
8. Environment variables required.
9. Commands to run the complete application.
10. Any external integrations that still require credentials.

For every checklist item, report one of:

- Implemented and tested
- Implemented but not fully tested
- Not implemented
- Blocked by missing configuration

Never report an untested feature as fully working.

---

# FINAL DEVELOPMENT INSTRUCTION

Build V2 as a production-minded scheduling module integrated into the existing FirstGear Driving School Management System.

Prioritise:

1. Correct scheduling logic.
2. Reliable double-booking prevention.
3. Accurate lesson counting.
4. Clear and simple user experience.
5. Secure role-based access.
6. Maintainable and readable code.
7. Complete integration with V1.
8. Thorough testing.

The finished system must allow office staff to manage real learner bookings, instructors, vehicles, and lesson schedules without relying on a physical whiteboard or manually checking multiple records.

**Do not stop after creating the UI. Complete the backend, database, integrations, validations, and tests.**

**Do not break existing V1 functionality.**

**Do not declare completion until the acceptance checklist has been verified.**