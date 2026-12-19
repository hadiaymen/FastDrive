
import { describe, expect, it } from "vitest";
import { calculateAge, formatPaise, formatPhone, labelize, rupeesToPaise } from "@/utils/format";
import { enquirySchema, learnerSchema, loginSchema } from "@/schemas";
import { calculateFinalFeePaise } from "@/features/enrollment/enrollment-form";
import { validateDocumentFile } from "@/features/documents/document-upload";

describe("money formatting (paise -> rupees, Indian grouping)", () => {
  it("formats whole rupees", () => {
    expect(formatPaise(350000)).toBe("₹3,500");
    expect(formatPaise(750000)).toBe("₹7,500");
    expect(formatPaise(1050000)).toBe("₹10,500");
    expect(formatPaise(70000)).toBe("₹700");
    expect(formatPaise(10000000)).toBe("₹1,00,000");
  });
  it("formats paise fractions and nulls", () => {
    expect(formatPaise(12345)).toBe("₹123.45");
    expect(formatPaise(null)).toBe("—");
    expect(rupeesToPaise(500)).toBe(50000);
  });
  it("calculates final fee after discount", () => {
    expect(calculateFinalFeePaise(750000, 500)).toBe(700000);
    expect(calculateFinalFeePaise(750000, 0)).toBe(750000);
    expect(calculateFinalFeePaise(70000, 1000)).toBe(0);
  });
});
describe("date/phone/label utils", () => {
  it("calculates age", () => {
    expect(calculateAge("2000-06-15", new Date("2026-06-14"))).toBe(25);
    expect(calculateAge("2000-06-15", new Date("2026-06-15"))).toBe(26);
    expect(calculateAge(null)).toBeNull();
  });
  it("formats Indian phone numbers", () => {
    expect(formatPhone("+919876543210")).toBe("+91 98765 43210");
    expect(formatPhone(null)).toBe("—");
  });
  it("labelizes enums", () => {
    expect(labelize("trial_requested")).toBe("Trial Requested");
    expect(labelize("walk_in")).toBe("Walk-in");
    expect(labelize("no_show")).toBe("No Show");
  });
});
describe("zod schemas mirror API validation", () => {
  it("login requires valid email and password", () => {
    expect(loginSchema.safeParse({ email: "bad", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.com", password: "secret" }).success).toBe(true);
  });
  it("enquiry requires name, valid phone, source, course, vehicle", () => {
    const bad = enquirySchema.safeParse({ full_name: "", phone_number: "123", source: "phone", interested_course_id: "", preferred_vehicle_type: "car" });
    expect(bad.success).toBe(false);
    const good = enquirySchema.safeParse({ full_name: "Anjali Menon", phone_number: "98765 43210", source: "whatsapp", interested_course_id: "c1", preferred_vehicle_type: "car" });
    expect(good.success).toBe(true);
  });
  it("learner rejects future date of birth", () => {
    const future = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const result = learnerSchema.safeParse({ full_name: "Test Learner", phone_number: "9876543210", preferred_vehicle_type: "car", date_of_birth: future });
    expect(result.success).toBe(false);
  });
});
describe("document file validation", () => {
  it("accepts PDF under 10MB, rejects other types and oversize", () => {
    expect(validateDocumentFile(new File(["x"], "id.pdf", { type: "application/pdf" }))).toBeNull();
    expect(validateDocumentFile(new File(["x"], "id.exe", { type: "application/octet-stream" }))).toMatch(/Only PDF/);
    const big = new File([new Uint8Array(11 * 1024 * 1024)], "big.pdf", { type: "application/pdf" });
    expect(validateDocumentFile(big)).toMatch(/10 MB/);
  });
});
