import type { Gender, Paginated, VehicleType } from "./index";

export type BookingStatus = "scheduled" | "confirmed" | "completed" | "cancelled" | "rescheduled" | "no_show";
export type LessonType = "included" | "extra";
export type VehicleStatus = "available" | "booked" | "under_maintenance" | "out_of_service" | "inactive";
export type NotificationChannel = "in_app" | "email" | "whatsapp" | "sms";
export type NotificationStatus = "scheduled" | "pending" | "sent" | "failed" | "cancelled" | "mock_not_sent" | "read";
export type LeaveApprovalStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface InstructorAvailability { id?: string; weekday: number; start_time: string; end_time: string; is_available: boolean; }
export interface InstructorBreak { id?: string; weekday: number | null; break_date: string | null; start_time: string; end_time: string; reason: string | null; }
export interface InstructorLeave { id: string; start_datetime: string; end_datetime: string; reason: string | null; approval_status: LeaveApprovalStatus; }
export interface Instructor {
  id: string; instructor_code: string; user_id: string | null; full_name: string;
  contact_number: string | null; email: string | null; gender: Gender | null;
  qualification: string | null; vehicle_types: VehicleType[]; is_active: boolean;
  availability: InstructorAvailability[]; breaks: InstructorBreak[]; leave: InstructorLeave[];
  upcoming_lessons_count: number; created_at: string; updated_at: string;
}
export interface Vehicle {
  id: string; vehicle_code: string; registration_number: string; vehicle_type: VehicleType;
  model: string | null; transmission_type: string | null;
  assigned_instructor_id: string | null; assigned_instructor_name: string | null;
  availability_status: VehicleStatus; operational_status: VehicleStatus; status: VehicleStatus;
  notes: string | null; upcoming_bookings_count: number; created_at: string; updated_at: string;
  is_placeholder?: boolean;
}
export interface Booking {
  id: string; booking_code: string; learner_id: string; learner_name: string; learner_code: string;
  enrollment_id: string | null; enrollment_code: string | null; course_id: string; course_name: string;
  instructor_id: string; instructor_name: string; vehicle_id: string;
  vehicle_registration_number: string; vehicle_type: VehicleType;
  start_datetime: string; end_datetime: string; lesson_duration_minutes: number;
  pickup_location: string | null; special_instructions: string | null;
  status: BookingStatus; lesson_type: LessonType;
  extra_lesson_price_paise: number | null; payment_reference: string | null;
  created_by: string | null; created_by_name: string | null;
  cancellation_reason: string | null; cancelled_at: string | null; cancelled_by: string | null;
  cancellation_counts_as_used: boolean | null;
  cancellation_requested_at: string | null; cancellation_request_reason: string | null;
  reschedule_count: number; created_at: string; updated_at: string;
}
export interface BookingHistoryEntry {
  id: string; booking_id?: string; action?: string; summary?: string;
  actor_name?: string | null; actor_user_id?: string | null; created_at: string;
  [key: string]: unknown;
}
export interface LessonBalance {
  learner_id: string; enrollment_id: string | null; course_id: string | null; course_name: string | null;
  total_lessons: number | null; completed_lessons: number; upcoming_lessons: number;
  remaining_lessons: number | null; cancelled_lessons: number; late_cancelled_lessons: number;
  no_show_lessons: number; used_lessons: number; extra_lessons: number;
  extra_lessons_completed: number; extra_lessons_upcoming: number;
}
export interface TimeRange { start_time: string; end_time: string; }
export interface LearnerPreferences {
  learner_id: string; preferred_days: number[]; preferred_time_ranges: TimeRange[];
  pickup_location: string | null; preferred_instructor_gender: Gender | null;
  special_notes: string | null; updated_at: string | null;
}
export interface AvailabilityInstructor { instructor: Instructor; available: boolean; reasons: string[]; }
export interface AvailabilityVehicle { vehicle: Vehicle; available: boolean; reasons: string[]; }
export interface AvailabilitySlot {
  start_datetime: string; end_datetime: string; instructor_ids: string[]; vehicle_ids: string[];
  matches_preference: boolean; preference_note: string | null;
}
export interface AvailabilityResponse {
  start_datetime: string; end_datetime: string; lesson_duration_minutes: number | null;
  course_id: string | null; vehicle_type: VehicleType | null;
  instructors: AvailabilityInstructor[]; vehicles: AvailabilityVehicle[];
  slots: AvailabilitySlot[]; preference_warning: string | null; alternative_slots: AvailabilitySlot[];
}
export interface SchedulingDashboard {
  today_lessons: number; upcoming_lessons: number; available_instructors: number;
  available_vehicles: number; pending_confirmations: number; cancelled_lessons: number;
  rescheduled_lessons: number; conflicts_requiring_attention: number;
  today_bookings?: Booking[]; upcoming_bookings?: Booking[];
  today?: Booking[]; upcoming?: Booking[];
  [key: string]: unknown;
}
export interface AppNotification {
  id: string; learner_id?: string | null; learner_name?: string | null;
  recipient_name?: string | null; recipient?: string | null; user_id?: string | null;
  channel: NotificationChannel; status?: NotificationStatus; delivery_status?: NotificationStatus;
  template_key?: string | null; event_type?: string | null; type?: string | null;
  title?: string | null; subject?: string | null; body?: string | null; message?: string | null;
  booking_id?: string | null; scheduled_at?: string | null; scheduled_for?: string | null; send_at?: string | null;
  sent_at?: string | null; read_at?: string | null; error?: string | null; error_message?: string | null; failure_reason?: string | null;
  created_at: string; updated_at?: string;
  [key: string]: unknown;
}
export interface NotificationTemplate {
  id?: string; template_key: string; channel: NotificationChannel;
  subject?: string | null; subject_template?: string | null; title?: string | null; body: string; body_template?: string | null; is_active?: boolean;
  [key: string]: unknown;
}
export interface SchedulingSettings {
  timezone: string; cancellation_threshold_hours: number;
  late_cancellation_counts_as_used: boolean; no_show_counts_as_used: boolean;
  reminder_hours: number[]; external_notifications_enabled: boolean;
  [key: string]: unknown;
}
export type BookingList = Paginated<Booking>;
export function notificationStatus(n: AppNotification): NotificationStatus {
  return (n.delivery_status ?? n.status ?? "pending") as NotificationStatus;
}
export function notificationType(n: AppNotification): string {
  return n.template_key ?? n.event_type ?? n.type ?? "notification";
}
