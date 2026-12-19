
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/enquiries",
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
vi.mock("@/hooks/queries", () => ({
  useCourses: () => ({ data: [], isLoading: false }),
  useLearnerOptions: () => ({ data: { items: [], total: 0, page: 1, page_size: 50 }, isLoading: false }),
  useEnquiryOptions: () => ({ data: { items: [], total: 0, page: 1, page_size: 50 }, isLoading: false }),
}));

import EnquiriesPage from "@/app/(app)/enquiries/page";
import DashboardPage from "@/app/(app)/dashboard/page";
import { dashboardService, enquiryService } from "@/services";
import { useAuthStore } from "@/stores/auth";

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
const enquiry = {
  id: "e1", enquiry_code: "ENQ-0001", full_name: "Anjali Menon", phone_number: "+919876543210",
  email: null, date_of_birth: null, address: null, source: "whatsapp", interested_course_id: "c1",
  interested_course: { id: "c1", name: "Car Learner" }, preferred_vehicle_type: "car",
  pickup_location: null, has_learner_licence: false, preferred_contact_time: null,
  additional_requirements: null, status: "new", registered_by_id: null, registered_by_name: null,
  converted_learner_id: null, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
};
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ token: "tok", hydrated: true, user: {
    id: "u1", email: "o@firstgear.local", full_name: "Owner", role: "owner",
    is_active: true, learner_id: null, created_at: "", updated_at: "" } });
});

describe("enquiries page search and filtering", () => {
  it("renders enquiries and refetches with search + status filter", async () => {
    vi.mocked(enquiryService.list).mockResolvedValue({ items: [enquiry] as never, total: 1, page: 1, page_size: 20 });
    render(<EnquiriesPage />, { wrapper });
    expect(await screen.findByText("Anjali Menon")).toBeInTheDocument();
    expect(screen.getAllByText("New").length).toBeGreaterThan(0);
    await userEvent.type(screen.getByLabelText(/search enquiries/i), "Anjali");
    await waitFor(() => expect(enquiryService.list).toHaveBeenCalledWith(
      expect.objectContaining({ search: "Anjali" })), { timeout: 3000 });
    await userEvent.selectOptions(screen.getByLabelText(/filter by status/i), "contacted");
    await waitFor(() => expect(enquiryService.list).toHaveBeenCalledWith(
      expect.objectContaining({ status: "contacted" })));
  });
  it("shows empty state when no enquiries match", async () => {
    vi.mocked(enquiryService.list).mockResolvedValue({ items: [], total: 0, page: 1, page_size: 20 });
    render(<EnquiriesPage />, { wrapper });
    expect(await screen.findByText(/no enquiries found/i)).toBeInTheDocument();
  });
});

describe("loading and error states", () => {
  it("shows loading skeleton while enquiries load", () => {
    vi.mocked(enquiryService.list).mockReturnValue(new Promise(() => {}));
    render(<EnquiriesPage />, { wrapper });
    expect(screen.getByRole("status", { name: /loading/i })).toBeInTheDocument();
  });
  it("shows error state with retry when API fails", async () => {
    vi.mocked(enquiryService.list).mockRejectedValue(new Error("Network down"));
    render(<EnquiriesPage />, { wrapper });
    expect(await screen.findByText(/network down/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
  it("dashboard renders stat cards from API", async () => {
    vi.mocked(dashboardService.stats).mockResolvedValue({
      total_enquiries: 42, new_enquiries: 5, registered_learners: 10, active_learners: 30,
      pending_enrollments: 3, pending_documents: 7, recent_registrations: [], recent_enquiries: [enquiry] as never,
    });
    render(<DashboardPage />, { wrapper });
    expect(await screen.findByText("42")).toBeInTheDocument();
    expect(screen.getByText("Total enquiries")).toBeInTheDocument();
    expect(screen.getByText("Pending documents")).toBeInTheDocument();
    expect(screen.getByText("Anjali Menon")).toBeInTheDocument();
  });
  it("instructor dashboard shows V1 notice instead of admin stats", async () => {
    useAuthStore.setState({ user: { id: "u2", email: "i@firstgear.local", full_name: "Instructor", role: "instructor", is_active: true, learner_id: null, created_at: "", updated_at: "" } });
    render(<DashboardPage />, { wrapper });
    expect(await screen.findByText(/instructor access in v1/i)).toBeInTheDocument();
    expect(dashboardService.stats).not.toHaveBeenCalled();
  });
});
