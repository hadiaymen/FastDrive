
import { z } from "zod";

export const phoneSchema = z.string().trim().min(1, "Phone number is required")
  .refine((v) => { const d = v.replace(/[\s\-()]/g, ""); return /^\+?\d{10,15}$/.test(d); },
    "Enter a valid phone number (10–15 digits)");
const optionalEmail = z.string().trim().email("Enter a valid email address").optional().or(z.literal(""));
const optionalDob = z.string().optional().or(z.literal(""))
  .refine((v) => !v || new Date(v) <= new Date(), "Date of birth cannot be in the future")
  .refine((v) => !v || !Number.isNaN(new Date(v).getTime()), "Enter a valid date of birth");

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const enquirySchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required"),
  phone_number: phoneSchema,
  source: z.enum(["phone", "walk_in", "whatsapp", "other"]),
  interested_course_id: z.string().min(1, "Select an interested course"),
  preferred_vehicle_type: z.enum(["car", "two_wheeler"]),
  email: optionalEmail,
  date_of_birth: optionalDob,
  address: z.string().optional().or(z.literal("")),
  pickup_location: z.string().optional().or(z.literal("")),
  has_learner_licence: z.boolean().default(false),
  preferred_contact_time: z.string().optional().or(z.literal("")),
  additional_requirements: z.string().optional().or(z.literal("")),
  status: z.enum(["new","contacted","trial_requested","trial_scheduled","trial_completed","converted","not_interested"]).optional(),
});
export type EnquiryValues = z.infer<typeof enquirySchema>;

export const learnerSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required"),
  phone_number: phoneSchema,
  date_of_birth: optionalDob,
  gender: z.enum(["female","male","other","prefer_not_to_say"]).optional().or(z.literal("")),
  email: optionalEmail,
  address: z.string().optional().or(z.literal("")),
  emergency_contact_name: z.string().optional().or(z.literal("")),
  emergency_contact_phone: z.string().optional().or(z.literal(""))
    .refine((v) => !v || /^\+?\d{10,15}$/.test(v.replace(/[\s\-()]/g, "")), "Enter a valid emergency contact number"),
  preferred_vehicle_type: z.enum(["car", "two_wheeler"]),
  has_learner_licence: z.boolean().default(false),
  learner_licence_number: z.string().optional().or(z.literal("")),
  previous_experience: z.string().optional().or(z.literal("")),
  pickup_location: z.string().optional().or(z.literal("")),
  special_requirements: z.string().optional().or(z.literal("")),
  registration_source: z.string().optional().or(z.literal("")),
  status: z.enum(["registered","awaiting_documents","enrollment_pending","active","on_hold","completed","cancelled"]).optional(),
});
export type LearnerValues = z.infer<typeof learnerSchema>;

export const convertSchema = z.object({
  emergency_contact_name: z.string().optional().or(z.literal("")),
  emergency_contact_phone: z.string().optional().or(z.literal(""))
    .refine((v) => !v || /^\+?\d{10,15}$/.test(v.replace(/[\s\-()]/g, "")), "Enter a valid phone number"),
  gender: z.enum(["female","male","other","prefer_not_to_say"]).optional().or(z.literal("")),
  learner_licence_number: z.string().optional().or(z.literal("")),
  previous_experience: z.string().optional().or(z.literal("")),
  date_of_birth: optionalDob,
});
export type ConvertValues = z.infer<typeof convertSchema>;

export const trialSchema = z.object({
  prospect_name: z.string().trim().min(2, "Prospect name is required"),
  phone_number: z.string().optional().or(z.literal(""))
    .refine((v) => !v || /^\+?\d{10,15}$/.test(v.replace(/[\s\-()]/g, "")), "Enter a valid phone number"),
  vehicle_type: z.enum(["car", "two_wheeler"]),
  enquiry_id: z.string().optional().or(z.literal("")),
  learner_id: z.string().optional().or(z.literal("")),
  preferred_date: z.string().optional().or(z.literal("")),
  preferred_time: z.string().optional().or(z.literal("")),
  pickup_location: z.string().optional().or(z.literal("")),
  status: z.enum(["requested","scheduled","completed","cancelled","no_show"]).default("requested"),
  staff_notes: z.string().optional().or(z.literal("")),
  feedback: z.string().optional().or(z.literal("")),
  learner_interest: z.enum(["", "yes", "no"]).optional(),
});
export type TrialValues = z.infer<typeof trialSchema>;

export const enrollmentSchema = z.object({
  learner_id: z.string().min(1, "Select a learner"),
  course_id: z.string().min(1, "Select a course"),
  discount_rupees: z.coerce.number({ invalid_type_error: "Enter a discount amount" }).min(0, "Discount cannot be negative").default(0),
  payment_status: z.enum(["unpaid","partially_paid","paid"]).default("unpaid"),
  status: z.enum(["draft","pending_documents","pending_signature","confirmed","cancelled"]).default("draft"),
});
export type EnrollmentValues = z.infer<typeof enrollmentSchema>;

export const userSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().optional().or(z.literal("")),
  role: z.enum(["owner","office_staff","instructor","learner","guardian"]),
  is_active: z.boolean().default(true),
  learner_id: z.string().optional().or(z.literal("")),
});
export type UserValues = z.infer<typeof userSchema>;
