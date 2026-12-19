
export type Role = "owner" | "office_staff" | "instructor" | "learner" | "guardian";
export type EnquirySource = "phone" | "walk_in" | "whatsapp" | "other";
export type VehicleType = "car" | "two_wheeler";
export type EnquiryStatus = "new" | "contacted" | "trial_requested" | "trial_scheduled" | "trial_completed" | "converted" | "not_interested";
export type LearnerStatus = "registered" | "awaiting_documents" | "enrollment_pending" | "active" | "on_hold" | "completed" | "cancelled";
export type TrialStatus = "requested" | "scheduled" | "completed" | "cancelled" | "no_show";
export type EnrollmentStatus = "draft" | "pending_documents" | "pending_signature" | "confirmed" | "cancelled";
export type PaymentStatus = "unpaid" | "partially_paid" | "paid";
export type DocumentType = "government_id" | "address_proof" | "photograph" | "other";
export type VerificationStatus = "not_uploaded" | "uploaded" | "under_review" | "verified" | "rejected" | "reupload_required";
export type Gender = "female" | "male" | "other" | "prefer_not_to_say";

export interface Paginated<T> { items: T[]; total: number; page: number; page_size: number; }
export interface User { id: string; email: string; full_name: string; role: Role; is_active: boolean; learner_id: string | null; created_at: string; updated_at: string; }
export interface CourseSummary { id: string; name: string; slug?: string; }
export interface Course {
  id: string; slug: string; name: string; description: string | null;
  price_paise: number; price_display: string; billing_note: string | null;
  lessons_count: number | null; lesson_duration_minutes: number | null;
  features: string[]; min_age_years: number; is_active: boolean; sort_order: number;
  vehicle_type?: VehicleType; extra_lesson_price_paise?: number | null;
  created_at: string; updated_at: string;
}
export interface HistoryEntry { id: string; action?: string; summary?: string; actor_name?: string | null; actor_user_id?: string | null; created_at: string; [key: string]: unknown; }
export interface Enquiry {
  id: string; enquiry_code: string; full_name: string; phone_number: string;
  email: string | null; date_of_birth: string | null; address: string | null;
  source: EnquirySource; interested_course_id: string; interested_course: CourseSummary | null;
  preferred_vehicle_type: VehicleType; pickup_location: string | null;
  has_learner_licence: boolean; preferred_contact_time: string | null;
  additional_requirements: string | null; status: EnquiryStatus;
  registered_by_id: string | null; registered_by_name: string | null;
  converted_learner_id: string | null; created_at: string; updated_at: string;
}
export interface LearnerSummary { id: string; learner_code: string; full_name: string; phone_number?: string; }
export interface EnquiryDetail extends Enquiry {
  history: HistoryEntry[];
  converted_learner: LearnerSummary | null;
  trials: Trial[];
}
export interface Learner {
  id: string; learner_code: string; full_name: string; date_of_birth: string | null;
  age: number | null; gender: Gender | null; phone_number: string; email: string | null;
  address: string | null; emergency_contact_name: string | null; emergency_contact_phone: string | null;
  preferred_vehicle_type: VehicleType; has_learner_licence: boolean;
  learner_licence_number: string | null; previous_experience: string | null;
  pickup_location: string | null; special_requirements: string | null;
  registration_date: string | null; registration_source: string | null;
  status: LearnerStatus; assigned_staff_id: string | null; assigned_staff_name: string | null;
  enquiry_id: string | null; created_at: string; updated_at: string;
}
export interface LearnerDetail extends Learner {
  enquiry: { id: string; enquiry_code: string; status: EnquiryStatus } | null;
  enrollments: Enrollment[]; documents: LearnerDocument[]; trials: Trial[]; history: HistoryEntry[];
}
export interface Trial {
  id: string; trial_code: string; enquiry_id: string | null; learner_id: string | null;
  prospect_name: string; phone_number: string | null; vehicle_type: VehicleType;
  preferred_date: string | null; preferred_time: string | null; pickup_location: string | null;
  status: TrialStatus; staff_notes: string | null; feedback: string | null;
  learner_interest: boolean | null; created_at: string; updated_at: string;
}
export interface Enrollment {
  id: string; enrollment_code: string; learner_id: string; learner: LearnerSummary | null;
  course_id: string; course: CourseSummary | null; enrollment_date: string | null;
  course_price_paise: number; discount_paise: number; final_fee_paise: number;
  payment_status: PaymentStatus; status: EnrollmentStatus; terms_accepted: boolean;
  created_at: string; updated_at: string;
}
export interface SignatureSummary {
  id: string; signer_name: string; consent: boolean; signed_at: string;
  document_version: string | number; signing_user_id: string | null; has_signature_image: boolean;
}
export interface EnrollmentForm {
  id: string; enrollment_id: string; version: number; terms_version: string;
  snapshot: Record<string, unknown>; generated_by_id: string | null;
  created_at: string; updated_at: string; signature: SignatureSummary | null;
}
export interface EnrollmentDetail extends Enrollment {
  form: { id: string; version: number; terms_version: string; created_at: string } | null;
  signature: SignatureSummary | null;
}
export interface LearnerDocument {
  id: string; learner_id: string; learner: LearnerSummary | null;
  document_type: DocumentType; original_filename: string; content_type: string;
  size_bytes: number; verification_status: VerificationStatus; review_notes: string | null;
  uploaded_by_id: string | null; uploaded_by_name: string | null;
  created_at: string; updated_at: string;
}
export interface DashboardStats {
  total_enquiries: number; new_enquiries: number; registered_learners: number;
  active_learners: number; pending_enrollments: number; pending_documents: number;
  recent_registrations: Learner[]; recent_enquiries: Enquiry[];
}
export interface AuditLog { id: string; actor_user_id: string | null; action: string; entity_type: string; entity_id: string | null; summary: string; created_at: string; }
