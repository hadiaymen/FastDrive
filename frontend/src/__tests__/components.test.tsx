
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockReplace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ id: "test-id" }),
}));
vi.mock("@/services", () => ({
  authService: { login: vi.fn(), logout: vi.fn(), me: vi.fn() },
  enquiryService: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), convert: vi.fn() },
  learnerService: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn() },
  trialService: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn() },
  courseService: { list: vi.fn(), get: vi.fn(), update: vi.fn() },
  enrollmentService: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), generateForm: vi.fn(), getForm: vi.fn(), sign: vi.fn() },
  documentService: { listAll: vi.fn(), listForLearner: vi.fn(), upload: vi.fn(), replace: vi.fn(), update: vi.fn(), remove: vi.fn(), fetchBlob: vi.fn() },
  dashboardService: { stats: vi.fn() },
  userService: { list: vi.fn(), create: vi.fn(), update: vi.fn() },
  auditService: { list: vi.fn() },
}));
const course = {
  id: "course-1", slug: "car-learner", name: "Car Learner", description: null, price_paise: 750000,
  price_display: "₹7,500", billing_note: null, lessons_count: 20, lesson_duration_minutes: 45,
  features: ["20 driving lessons"], min_age_years: 18, is_active: true, sort_order: 2,
  created_at: "", updated_at: "",
};
vi.mock("@/hooks/queries", () => ({
  useCourses: () => ({ data: [course], isLoading: false }),
  useLearnerOptions: () => ({ data: { items: [{ id: "learner-1", learner_code: "LRN-0001", full_name: "Anjali Menon", phone_number: "+919876543210", preferred_vehicle_type: "car" }], total: 1, page: 1, page_size: 50 }, isLoading: false }),
  useEnquiryOptions: () => ({ data: { items: [], total: 0, page: 1, page_size: 50 }, isLoading: false }),
}));

import LoginPage from "@/app/login/page";
import { Sidebar, navItemsForUser } from "@/components/layout/sidebar";
import { EnquiryForm } from "@/features/enquiries/enquiry-form";
import { LearnerForm } from "@/features/learners/learner-form";
import { EnrollmentForm } from "@/features/enrollment/enrollment-form";
import { DocumentUpload } from "@/features/documents/document-upload";
import { SignatureCanvas, type SignatureCanvasHandle } from "@/features/enrollment/signature-canvas";
import { authService, documentService, enquiryService, enrollmentService, learnerService } from "@/services";
import type { User } from "@/types";

function makeUser(role: User["role"], learnerId: string | null = null): User {
  return { id: "u1", email: "a@firstgear.local", full_name: "Test User", role, is_active: true, learner_id: learnerId, created_at: "", updated_at: "" };
}
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

describe("login form", () => {
  it("shows validation errors for empty submit", async () => {
    render(<LoginPage />);
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(authService.login).not.toHaveBeenCalled();
  });
  it("submits credentials and redirects on success", async () => {
    vi.mocked(authService.login).mockResolvedValue({ access_token: "tok", token_type: "bearer", user: makeUser("owner") });
    render(<LoginPage />);
    await userEvent.type(screen.getByLabelText(/email/i), "owner@firstgear.local");
    await userEvent.type(screen.getByLabelText(/password/i), "ChangeMe123!");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(authService.login).toHaveBeenCalledWith("owner@firstgear.local", "ChangeMe123!"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/dashboard"));
  });
  it("shows invalid-credentials error on 401", async () => {
    const err = Object.assign(new Error("401"), { isAxiosError: true, response: { status: 401, data: { detail: "bad" } } });
    vi.mocked(authService.login).mockRejectedValue(err);
    render(<LoginPage />);
    await userEvent.type(screen.getByLabelText(/email/i), "owner@firstgear.local");
    await userEvent.type(screen.getByLabelText(/password/i), "wrong");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/invalid email or password/i)).toBeInTheDocument();
  });
});

describe("sidebar role visibility", () => {
  it("owner and office staff see all sections", () => {
    expect(navItemsForUser(makeUser("owner")).map((i) => i.label)).toEqual(
      ["Overview", "Enquiries", "Learners", "Trial Lessons", "Scheduling", "Training", "Practice Tests", "Guardians", "Instructors", "Vehicles", "Notifications", "Courses", "Enrollments", "Documents", "Settings"]);
    expect(navItemsForUser(makeUser("office_staff"))).toHaveLength(15);
  });
  it("instructor sees scheduling and own record, not admin sections", () => {
    render(<Sidebar user={makeUser("instructor")} open onClose={() => {}} onLogout={() => {}} />);
    expect(screen.getByText("Courses")).toBeInTheDocument();
    expect(screen.getByText("Scheduling")).toBeInTheDocument();
    expect(screen.getByText("Notifications")).toBeInTheDocument();
    expect(screen.queryByText("Vehicles")).not.toBeInTheDocument();
    expect(screen.queryByText("Enquiries")).not.toBeInTheDocument();
    expect(screen.queryByText("Learners")).not.toBeInTheDocument();
    expect(screen.queryByText("Documents")).not.toBeInTheDocument();
  });
  it("learner sees own profile, schedule and enrollments only", () => {
    const labels = navItemsForUser(makeUser("learner", "learner-1")).map((i) => i.label);
    expect(labels).toEqual(["My Profile", "My Schedule", "Training", "Practice Tests", "Notifications", "My Enrollments", "Courses", "Settings"]);
  });
});

describe("enquiry form", () => {
  it("validates required fields, then submits to API", async () => {
    vi.mocked(enquiryService.create).mockResolvedValue({ id: "e1" } as never);
    const onSuccess = vi.fn();
    render(<EnquiryForm onSuccess={onSuccess} onCancel={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: /add enquiry/i }));
    expect(await screen.findByText(/full name is required/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/full name/i), "Anjali Menon");
    await userEvent.type(screen.getByLabelText(/phone number/i), "9876543210");
    await userEvent.selectOptions(screen.getByLabelText(/interested course/i), "course-1");
    await userEvent.click(screen.getByRole("button", { name: /add enquiry/i }));
    await waitFor(() => expect(enquiryService.create).toHaveBeenCalled());
    const payload = vi.mocked(enquiryService.create).mock.calls[0][0];
    expect(payload).toMatchObject({ full_name: "Anjali Menon", phone_number: "9876543210", interested_course_id: "course-1", source: "phone" });
    expect(onSuccess).toHaveBeenCalled();
  });
});

describe("learner registration form", () => {
  it("validates phone and submits", async () => {
    vi.mocked(learnerService.create).mockResolvedValue({ id: "l1" } as never);
    const onSuccess = vi.fn();
    render(<LearnerForm onSuccess={onSuccess} onCancel={() => {}} />);
    await userEvent.type(screen.getByLabelText(/full name/i), "Rahul Nair");
    await userEvent.type(screen.getByLabelText(/^phone number/i), "123");
    await userEvent.click(screen.getByRole("button", { name: /add learner/i }));
    expect(await screen.findByText(/valid phone number/i)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(/^phone number/i));
    await userEvent.type(screen.getByLabelText(/^phone number/i), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: /add learner/i }));
    await waitFor(() => expect(learnerService.create).toHaveBeenCalled());
    expect(onSuccess).toHaveBeenCalled();
  });
});

describe("enrollment form: course selection, fee calculation, submission", () => {
  it("shows fee breakdown with discount and submits paise amounts", async () => {
    vi.mocked(enrollmentService.create).mockResolvedValue({ id: "en1", enrollment_code: "ENR-0001" } as never);
    const onSuccess = vi.fn();
    render(<EnrollmentForm onSuccess={onSuccess} onCancel={() => {}} />);
    await userEvent.selectOptions(screen.getByLabelText(/^learner/i), "learner-1");
    await userEvent.selectOptions(screen.getByLabelText(/^course/i), "course-1");
    expect(await screen.findByText(/fee breakdown/i, { selector: "div" }).catch(() => null) ?? screen.getByText("Final fee")).toBeTruthy();
    expect(screen.getAllByText("₹7,500").length).toBeGreaterThan(0);
    const discount = screen.getByLabelText(/discount/i);
    await userEvent.clear(discount);
    await userEvent.type(discount, "500");
    expect(await screen.findByText("₹7,000")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /create enrollment/i }));
    await waitFor(() => expect(enrollmentService.create).toHaveBeenCalledWith(
      expect.objectContaining({ learner_id: "learner-1", course_id: "course-1", discount_paise: 50000 })));
    expect(onSuccess).toHaveBeenCalled();
  });
});

describe("document upload component", () => {
  it("rejects invalid file types and uploads valid files", async () => {
    vi.mocked(documentService.upload).mockResolvedValue({ id: "d1" } as never);
    const onUploaded = vi.fn();
    render(<DocumentUpload learnerId="learner-1" onUploaded={onUploaded} />);
    const input = screen.getByLabelText(/file \(pdf/i) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "evil.exe", { type: "application/octet-stream" })] } });
    await userEvent.click(screen.getByRole("button", { name: /upload document/i }));
    expect(await screen.findByText(/only pdf/i)).toBeInTheDocument();
    expect(documentService.upload).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [new File(["x"], "id.pdf", { type: "application/pdf" })] } });
    await userEvent.click(screen.getByRole("button", { name: /upload document/i }));
    await waitFor(() => expect(documentService.upload).toHaveBeenCalledWith("learner-1", expect.any(File), "government_id"));
    expect(onUploaded).toHaveBeenCalled();
  });
});

describe("signature canvas", () => {
  it("captures drawing, reports data URL, and clears", () => {
    const ctx = { fillStyle: "", strokeStyle: "", lineWidth: 0, lineCap: "", lineJoin: "",
      fillRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,abc");
    vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue(
      { left: 0, top: 0, width: 640, height: 220, right: 640, bottom: 220, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    const ref = React.createRef<SignatureCanvasHandle>();
    const onChange = vi.fn();
    render(<SignatureCanvas ref={ref} onChange={onChange} />);
    const canvas = screen.getByLabelText(/signature drawing area/i);
    expect(ref.current?.isEmpty()).toBe(true);
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 60, clientY: 40, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(onChange).toHaveBeenCalledWith(true);
    expect(ref.current?.toDataURL()).toBe("data:image/png;base64,abc");
    fireEvent.click(screen.getByRole("button", { name: /clear/i }));
    expect(ref.current?.isEmpty()).toBe(true);
    expect(ref.current?.toDataURL()).toBeNull();
  });
});
