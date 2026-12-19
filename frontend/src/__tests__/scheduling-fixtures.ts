export const booking = {
  id: "b1", booking_code: "BKG-0001", learner_id: "l1", learner_name: "Anjali Menon", learner_code: "LRN-0001",
  enrollment_id: "en1", enrollment_code: "ENR-0001", course_id: "c1", course_name: "Car Learner",
  instructor_id: "i1", instructor_name: "Priya Nair", vehicle_id: "v1",
  vehicle_registration_number: "KL 39 A 1234", vehicle_type: "car",
  start_datetime: "2026-12-21T04:30:00Z", end_datetime: "2026-12-21T05:30:00Z",
  lesson_duration_minutes: 60, pickup_location: "Kaloor", special_instructions: null,
  status: "scheduled", lesson_type: "included", extra_lesson_price_paise: null, payment_reference: null,
  created_by: "u1", created_by_name: "Owner", cancellation_reason: null, cancelled_at: null,
  cancelled_by: null, cancellation_counts_as_used: null, cancellation_requested_at: null,
  cancellation_request_reason: null, reschedule_count: 0,
  created_at: "2026-12-19T00:00:00Z", updated_at: "2026-12-19T00:00:00Z",
};
export const instructor = {
  id: "i1", instructor_code: "INS-0001", user_id: "u-ins", full_name: "Priya Nair",
  contact_number: "+919876543210", email: "priya@firstgear.local", gender: "female",
  qualification: "LMV, 8 years", vehicle_types: ["car"], is_active: true,
  availability: [{ id: "a1", weekday: 0, start_time: "08:00:00", end_time: "18:00:00", is_available: true }],
  breaks: [{ id: "br1", weekday: 0, break_date: null, start_time: "13:00:00", end_time: "14:00:00", reason: "Lunch" }],
  leave: [{ id: "lv1", start_datetime: "2026-12-25T00:00:00Z", end_datetime: "2026-12-26T00:00:00Z", reason: "Family", approval_status: "pending" }],
  upcoming_lessons_count: 3, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
};
export const vehicle = {
  id: "v1", vehicle_code: "VEH-0001", registration_number: "KL 39 A 1234", vehicle_type: "car",
  model: "Maruti Swift", transmission_type: "manual", assigned_instructor_id: "i1",
  assigned_instructor_name: "Priya Nair", availability_status: "available",
  operational_status: "available", status: "available", notes: null,
  upcoming_bookings_count: 2, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
};
export const placeholderVehicle = {
  ...vehicle, id: "v2", vehicle_code: "VEH-0002", registration_number: "SAMPLE-CAR-1",
  notes: "Placeholder sample vehicle", assigned_instructor_id: null, assigned_instructor_name: null,
};
export const balance = {
  learner_id: "l1", enrollment_id: "en1", course_id: "c1", course_name: "Car Learner",
  total_lessons: 15, completed_lessons: 4, upcoming_lessons: 2, remaining_lessons: 9,
  cancelled_lessons: 1, late_cancelled_lessons: 1, no_show_lessons: 0, used_lessons: 5,
  extra_lessons: 1, extra_lessons_completed: 1, extra_lessons_upcoming: 0,
};
export const preferences = {
  learner_id: "l1", preferred_days: [0, 2], preferred_time_ranges: [{ start_time: "09:00:00", end_time: "12:00:00" }],
  pickup_location: "Kaloor", preferred_instructor_gender: "female", special_notes: "Nervous in traffic",
  updated_at: "2026-12-19T00:00:00Z",
};
export const dashboard = {
  today_lessons: 5, upcoming_lessons: 12, available_instructors: 3, available_vehicles: 4,
  pending_confirmations: 2, cancelled_lessons: 1, rescheduled_lessons: 1,
  conflicts_requiring_attention: 0, today_bookings: [booking], upcoming_bookings: [booking],
};
export const availability = {
  start_datetime: "2026-12-21T04:30:00Z", end_datetime: "2026-12-21T05:30:00Z",
  lesson_duration_minutes: 60, course_id: "c1", vehicle_type: "car",
  instructors: [
    { instructor, available: true, reasons: [] },
    { instructor: { ...instructor, id: "i2", full_name: "Ravi Kumar", gender: "male" }, available: false, reasons: ["Already booked at this time"] },
  ],
  vehicles: [
    { vehicle, available: true, reasons: [] },
    { vehicle: placeholderVehicle, available: false, reasons: ["Under maintenance"] },
  ],
  slots: [], preference_warning: null, alternative_slots: [],
};
export const notification = {
  id: "n1", learner_id: "l1", learner_name: "Anjali Menon", channel: "whatsapp",
  delivery_status: "mock_not_sent", template_key: "lesson_reminder",
  title: "Lesson reminder", body: "Your lesson is tomorrow at 10 AM.",
  booking_id: "b1", created_at: "2026-12-19T00:00:00Z",
};
export const course = {
  id: "c1", slug: "car-learner", name: "Car Learner", description: null, price_paise: 1050000,
  price_display: "₹10,500", billing_note: null, lessons_count: 15, lesson_duration_minutes: 60,
  features: [], min_age_years: 18, is_active: true, sort_order: 1,
  vehicle_type: "car", extra_lesson_price_paise: 70000,
  created_at: "", updated_at: "",
};
export function makeUser(role: string, learnerId: string | null = null) {
  return {
    id: role === "instructor" ? "u-ins" : "u1", email: "o@firstgear.local", full_name: "Test User",
    role, is_active: true, learner_id: learnerId, created_at: "", updated_at: "",
  } as never;
}
