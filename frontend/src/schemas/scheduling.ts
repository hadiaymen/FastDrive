import { z } from "zod";

const optionalText = z.string().optional().or(z.literal(""));
export const bookingSchema = z.object({
  learner_id: z.string().min(1, "Select a learner"),
  enrollment_id: optionalText,
  start_local: z.string().min(1, "Choose a date and time")
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Enter a valid date and time"),
  instructor_id: z.string().min(1, "Select an available instructor"),
  vehicle_id: z.string().min(1, "Select an available vehicle"),
  pickup_location: optionalText,
  special_instructions: optionalText,
  lesson_type: z.enum(["included", "extra"]).default("included"),
  status: z.enum(["scheduled", "confirmed"]).default("scheduled"),
  extra_price_rupees: z.string().optional().or(z.literal(""))
    .refine((v) => !v || (Number(v) >= 0 && !Number.isNaN(Number(v))), "Enter a valid price"),
  payment_reference: optionalText,
  preference_override: z.boolean().default(false),
  preference_override_reason: optionalText,
}).refine((v) => !v.preference_override || (v.preference_override_reason ?? "").trim().length >= 3,
  { message: "Give a reason for overriding the instructor preference", path: ["preference_override_reason"] });
export type BookingValues = z.infer<typeof bookingSchema>;

export const rescheduleSchema = z.object({
  start_local: z.string().min(1, "Choose the new date and time"),
  instructor_id: optionalText,
  vehicle_id: optionalText,
  reason: optionalText,
});
export type RescheduleValues = z.infer<typeof rescheduleSchema>;

export const reasonSchema = z.object({ reason: z.string().trim().min(3, "Give a reason (at least 3 characters)") });
export type ReasonValues = z.infer<typeof reasonSchema>;

export const instructorSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required"),
  contact_number: optionalText.refine((v) => !v || /^\+?\d{10,15}$/.test(v.replace(/[\s\-()]/g, "")), "Enter a valid phone number"),
  email: z.string().trim().email("Enter a valid email address").optional().or(z.literal("")),
  gender: z.enum(["female", "male", "other", "prefer_not_to_say"]).optional().or(z.literal("")),
  qualification: optionalText,
  user_id: optionalText,
  is_active: z.boolean().default(true),
});
export type InstructorValues = z.infer<typeof instructorSchema>;

export const vehicleSchema = z.object({
  registration_number: z.string().trim().min(3, "Registration number is required"),
  vehicle_type: z.enum(["car", "two_wheeler"]),
  model: optionalText,
  transmission_type: optionalText,
  assigned_instructor_id: optionalText,
  availability_status: z.enum(["available", "under_maintenance", "out_of_service", "inactive"]).default("available"),
  notes: optionalText,
});
export type VehicleValues = z.infer<typeof vehicleSchema>;

export const preferencesSchema = z.object({
  pickup_location: optionalText,
  preferred_instructor_gender: z.enum(["female", "male", "other", "prefer_not_to_say"]).optional().or(z.literal("")),
  special_notes: optionalText,
});
export type PreferencesValues = z.infer<typeof preferencesSchema>;

export const schedulingSettingsSchema = z.object({
  cancellation_threshold_hours: z.coerce.number().min(0, "Cannot be negative").max(720),
  late_cancellation_counts_as_used: z.boolean().default(true),
  no_show_counts_as_used: z.boolean().default(true),
  reminder_hours: z.string().refine(
    (v) => v.trim() === "" || v.split(",").every((s) => /^\d+(\.\d+)?$/.test(s.trim())),
    "Enter reminder hours as comma-separated numbers, e.g. 24, 2"),
});
export type SchedulingSettingsValues = z.infer<typeof schedulingSettingsSchema>;
