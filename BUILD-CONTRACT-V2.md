# FastDrive V2 build contract

This contract binds the backend and frontend implementations. Existing V1 conventions remain: snake_case JSON, money in integer paise, list envelope `{items,total,page,page_size}`, errors `{detail}` (409 conflicts may add `resource`), Bearer JWT, UUID ids.

## Time and statuses
- API datetimes are ISO 8601 with offset; backend stores UTC and interprets recurring availability in `Asia/Kolkata` by default (`SCHOOL_TIMEZONE`).
- Weekday: Monday=0 ... Sunday=6.
- Booking status: `scheduled|confirmed|completed|cancelled|rescheduled|no_show`. Active occupying statuses: scheduled, confirmed, rescheduled.
- Lesson type: `included|extra`.
- Vehicle type: existing `car|two_wheeler` (scooter courses use two_wheeler).
- Vehicle status: `available|booked|under_maintenance|out_of_service|inactive`. Manual availability cannot be set to booked; booked is derived for display when an active booking is current/next, while stored operational availability remains available.
- Instructor gender: `female|male|other|prefer_not_to_say` or null. Only staff/owner see gender in instructor payloads; learner/instructor payloads omit/null it.
- Notification channel: `in_app|email|whatsapp|sms`; delivery status: `scheduled|pending|sent|failed|cancelled|mock_not_sent|read`.
- Leave approval: `pending|approved|rejected|cancelled`; only approved leave blocks.

## Course extension
Course payload adds:
- `vehicle_type`: `car|two_wheeler`
- `extra_lesson_price_paise`: integer or null
Existing `lessons_count` (null = pay-per-lesson) and `lesson_duration_minutes` are authoritative. Owner course PATCH may update these fields.

## Instructor payload
`id, instructor_code, user_id, full_name, contact_number, email, gender, qualification, vehicle_types[], is_active, availability[], breaks[], leave[], upcoming_lessons_count, created_at, updated_at`
Availability item: `id, weekday, start_time, end_time, is_available` (HH:MM:SS).
Break item: `id, weekday|null, break_date|null, start_time, end_time, reason`.
Leave item: `id, start_datetime, end_datetime, reason, approval_status`.
Create/update accepts the scalar fields plus optional `availability`, `breaks`, `leave` arrays. Dedicated endpoints also exist below.

## Vehicle payload
`id, vehicle_code, registration_number, vehicle_type, model, transmission_type, assigned_instructor_id, assigned_instructor_name, availability_status, operational_status, status, notes, upcoming_bookings_count, created_at, updated_at`
`status` is display status (may be booked); `availability_status`/`operational_status` are stored manual state.

## Booking payload
`id, booking_code, learner_id, learner_name, learner_code, enrollment_id, enrollment_code, course_id, course_name, instructor_id, instructor_name, vehicle_id, vehicle_registration_number, vehicle_type, start_datetime, end_datetime, lesson_duration_minutes, pickup_location, special_instructions, status, lesson_type, extra_lesson_price_paise, payment_reference, created_by, created_by_name, cancellation_reason, cancelled_at, cancelled_by, cancellation_counts_as_used, cancellation_requested_at, cancellation_request_reason, reschedule_count, created_at, updated_at`

Create booking request:
`learner_id, enrollment_id?, instructor_id, vehicle_id, start_datetime, pickup_location?, special_instructions?, lesson_type?, allow_extra?, extra_lesson_price_paise?, payment_reference?, status?` where status may only be scheduled/confirmed. End is calculated from course. If enrollment omitted, backend resolves the learner's confirmed enrollment (error if none/multiple ambiguous). Included lessons require remaining allowance; if exhausted and `allow_extra=true` or lesson_type=extra, create extra lesson. Refresher/pay-per-lesson courses are extra-priced per lesson using course price unless an explicit price is supplied.

PATCH booking may update instructor_id, vehicle_id, pickup_location, special_instructions, status (scheduled/confirmed only), payment_reference. Time changes use reschedule.
Cancel request: `{reason}`. Reschedule: `{new_start_datetime, instructor_id?, vehicle_id?, reason?}`.
Complete/no-show: optional `{reason}`.

## Lesson balance payload
`learner_id, enrollment_id, course_id, course_name, total_lessons|null, completed_lessons, upcoming_lessons, remaining_lessons|null, cancelled_lessons, late_cancelled_lessons, no_show_lessons, used_lessons, extra_lessons, extra_lessons_completed, extra_lessons_upcoming`
Remaining = total - used - upcoming included lessons (never below 0), so future bookings reserve allowance without counting as used. Used = completed included + late cancellations counting as used + no-shows counting as used.

## Preferences payload
`learner_id, preferred_days[], preferred_time_ranges[{start_time,end_time}], pickup_location, preferred_instructor_gender, special_notes, updated_at`
Staff/owner can read/write. Learner can read/write own non-sensitive scheduling preferences; special_notes and preferred gender are staff-only in responses to learner/instructor (null). Instructor cannot access preferences.

## Availability
`GET /availability?start_datetime=&end_datetime=&learner_id=&enrollment_id=&course_id=&vehicle_type=&preferred_instructor_gender=`
Response:
```
{start_datetime,end_datetime,lesson_duration_minutes,course_id,vehicle_type,
 instructors:[{instructor, available, reasons[]}],
 vehicles:[{vehicle, available, reasons[]}],
 slots:[{start_datetime,end_datetime,instructor_ids[],vehicle_ids[],matches_preference,preference_note}],
 preference_warning: string|null,
 alternative_slots:[same as slots]}
```
Also `/availability/instructors`, `/availability/vehicles`, `/availability/slots` return the corresponding arrays/object. Slot search range is capped (14 days) and uses 15-minute increments within instructor availability.

## Endpoints
- Instructors: GET/POST `/instructors`; GET/PATCH `/instructors/{id}`; GET/PUT `/instructors/{id}/availability`; POST `/instructors/{id}/breaks`; DELETE `/instructors/{id}/breaks/{break_id}`; GET/POST `/instructors/{id}/leave`; PATCH `/instructors/{id}/leave/{leave_id}`; GET `/instructors/{id}/schedule`.
- Vehicles: GET/POST `/vehicles`; GET/PATCH `/vehicles/{id}`; PATCH `/vehicles/{id}/status`; GET `/vehicles/{id}/schedule`.
- Bookings: GET/POST `/bookings`; GET/PATCH `/bookings/{id}`; POST `/bookings/{id}/cancel|reschedule|complete|no-show`; GET `/bookings/{id}/history`.
- Availability as above.
- Learner scheduling: GET `/learners/{id}/schedule`; GET `/learners/{id}/lesson-balance` (optional enrollment_id query); GET/PUT `/learners/{id}/preferences`; GET `/learners/{id}/lessons`.
- Lessons: GET `/lessons`; POST `/lessons/{booking_id}/complete|no-show` (aliases).
- Scheduling dashboard: GET `/scheduling/dashboard` returning counts: today_lessons, upcoming_lessons, available_instructors, available_vehicles, pending_confirmations, cancelled_lessons, rescheduled_lessons, conflicts_requiring_attention, plus today/upcoming booking arrays.
- Notifications: GET `/notifications`; PATCH `/notifications/{id}` (mark read/cancel/retry action); POST `/notifications/{id}/retry`; GET/PUT `/notification-templates` (owner/staff; templates keyed by template_key+channel).
- Scheduling settings: GET `/scheduling/settings`; PATCH owner-only. Fields: timezone, cancellation_threshold_hours, late_cancellation_counts_as_used, no_show_counts_as_used, reminder_hours[], external_notifications_enabled (read-only false unless providers configured).
- WebSocket: `/api/v1/ws/schedule?token=<jwt>`; server sends `{type:"connected"}` then `{type:"booking_changed", action, booking_id, learner_id, instructor_id, vehicle_id}` filtered by role. Client refetches authoritative REST data.

## RBAC
- Owner/office_staff: full scheduling operations. Instructor/vehicle management: owner+office_staff.
- Instructor: list/view own instructor record and assigned bookings/learners only; complete/no-show assigned bookings; cannot create/edit/cancel bookings except cancellation request on assigned booking; availability change is a request via leave POST with pending status for own record.
- Learner: own bookings/schedule/balance/notifications only; cancellation request only; no instructor/vehicle management and no other learner data.
- Booking list filters: start_datetime,end_datetime,instructor_id,vehicle_id,learner_id,course_id,status,search,page,page_size. Backend scopes instructor/learner automatically.
