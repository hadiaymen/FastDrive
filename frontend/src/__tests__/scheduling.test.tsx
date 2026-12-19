import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  availability, balance, booking, course, dashboard, instructor, makeUser,
  notification, placeholderVehicle, preferences, vehicle,
} from "./scheduling-fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/scheduling",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ id: "l1" }),
}));
vi.mock("@/hooks/useScheduleSocket", () => ({ useScheduleSocket: vi.fn() }));
// Stub FullCalendar: expose events + simulate slot/event clicks and range changes.
vi.mock("next/dynamic", () => ({
  default: () => (props: Record<string, unknown>) => {
    const events = props.events as Array<{ id: string; title: string; backgroundColor: string }>;
    const toolbar = props.headerToolbar as { right: string };
    React.useEffect(() => {
      (props.datesSet as (a: unknown) => void)?.({ startStr: "2026-12-21T00:00:00+05:30", endStr: "2026-12-28T00:00:00+05:30" });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return (
      <div data-testid="fullcalendar" data-timezone={String(props.timeZone)} data-views={toolbar.right}>
        {events.map((e) => (
          <button key={e.id} data-color={e.backgroundColor}
            onClick={() => (props.eventClick as (a: unknown) => void)({ event: { extendedProps: { booking } } })}>
            {e.title}
          </button>
        ))}
        <button onClick={() => (props.dateClick as (a: unknown) => void)({ date: new Date("2026-12-22T04:30:00Z") })}>
          Simulate slot click
        </button>
      </div>
    );
  },
}));
vi.mock("@/services", () => ({
  learnerService: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn() },
  courseService: { list: vi.fn(), get: vi.fn(), update: vi.fn() },
}));
vi.mock("@/services/scheduling", () => ({
  instructorService: {
    list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), setAvailability: vi.fn(),
    addBreak: vi.fn(), deleteBreak: vi.fn(), listLeave: vi.fn(), addLeave: vi.fn(),
    updateLeave: vi.fn(), schedule: vi.fn(),
  },
  vehicleService: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), setStatus: vi.fn(), schedule: vi.fn() },
  bookingService: {
    list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), cancel: vi.fn(),
    reschedule: vi.fn(), complete: vi.fn(), noShow: vi.fn(), history: vi.fn(),
  },
  availabilityService: { check: vi.fn() },
  learnerSchedulingService: {
    schedule: vi.fn(), lessons: vi.fn(), balance: vi.fn(), preferences: vi.fn(), updatePreferences: vi.fn(),
  },
  schedulingService: { dashboard: vi.fn(), settings: vi.fn(), updateSettings: vi.fn() },
  notificationService: { list: vi.fn(), update: vi.fn(), markRead: vi.fn(), retry: vi.fn(), templates: vi.fn(), updateTemplates: vi.fn() },
}));
vi.mock("@/hooks/queries", () => ({
  useCourses: () => ({ data: [course], isLoading: false }),
  useLearnerOptions: () => ({
    data: { items: [{ id: "l1", learner_code: "LRN-0001", full_name: "Anjali Menon", phone_number: "+919876543210" }], total: 1, page: 1, page_size: 50 },
    isLoading: false,
  }),
  useEnquiryOptions: () => ({ data: { items: [] }, isLoading: false }),
}));

import SchedulingPage from "@/app/(app)/scheduling/page";
import InstructorsPage from "@/app/(app)/instructors/page";
import VehiclesPage from "@/app/(app)/vehicles/page";
import NotificationsPage from "@/app/(app)/notifications/page";
import { BookingForm } from "@/features/scheduling/booking-form";
import { BookingDetail } from "@/features/scheduling/booking-detail";
import { LearnerSchedulingSection } from "@/features/scheduling/learner-scheduling";
import { navItemsForUser } from "@/components/layout/sidebar";
import {
  availabilityService, bookingService, instructorService, learnerSchedulingService,
  notificationService, schedulingService, vehicleService,
} from "@/services/scheduling";
import { learnerService } from "@/services";
import { useAuthStore } from "@/stores/auth";
import { isoToKolkataLocal, kolkataLocalToISO, scheduleWsUrl } from "@/utils/scheduling";

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
const page = <T,>(items: T[]) => ({ items, total: items.length, page: 1, page_size: 20 });

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ token: "tok", hydrated: true, user: makeUser("owner") });
  vi.mocked(schedulingService.dashboard).mockResolvedValue(dashboard as never);
  vi.mocked(bookingService.list).mockResolvedValue(page([booking]) as never);
  vi.mocked(bookingService.get).mockResolvedValue(booking as never);
  vi.mocked(bookingService.history).mockResolvedValue([
    { id: "h1", action: "created", summary: "Booking created", actor_name: "Owner", created_at: "2026-12-19T00:00:00Z" },
  ] as never);
  vi.mocked(instructorService.list).mockResolvedValue(page([instructor]) as never);
  vi.mocked(instructorService.get).mockResolvedValue(instructor as never);
  vi.mocked(instructorService.schedule).mockResolvedValue([booking] as never);
  vi.mocked(vehicleService.list).mockResolvedValue(page([vehicle, placeholderVehicle]) as never);
  vi.mocked(vehicleService.get).mockResolvedValue(vehicle as never);
  vi.mocked(vehicleService.schedule).mockResolvedValue([booking] as never);
  vi.mocked(availabilityService.check).mockResolvedValue(availability as never);
  vi.mocked(learnerSchedulingService.balance).mockResolvedValue([balance] as never);
  vi.mocked(learnerSchedulingService.preferences).mockResolvedValue(preferences as never);
  vi.mocked(learnerSchedulingService.lessons).mockResolvedValue([
    booking,
    { ...booking, id: "b2", booking_code: "BKG-0002", status: "completed" },
    { ...booking, id: "b3", booking_code: "BKG-0003", status: "cancelled" },
    { ...booking, id: "b4", booking_code: "BKG-0004", status: "rescheduled", reschedule_count: 1 },
    { ...booking, id: "b5", booking_code: "BKG-0005", lesson_type: "extra", status: "completed" },
  ] as never);
  vi.mocked(learnerSchedulingService.schedule).mockResolvedValue([booking] as never);
  vi.mocked(notificationService.list).mockResolvedValue(page([notification]) as never);
  vi.mocked(learnerService.get).mockResolvedValue({
    id: "l1", full_name: "Anjali Menon", pickup_location: "Kaloor",
    enrollments: [{ id: "en1", enrollment_code: "ENR-0001", course_id: "c1", course: { id: "c1", name: "Car Learner" }, status: "confirmed" }],
  } as never);
});

describe("scheduling utils", () => {
  it("converts Kolkata wall time to offset ISO and back", () => {
    expect(kolkataLocalToISO("2026-12-21T10:00")).toBe("2026-12-21T10:00:00+05:30");
    expect(isoToKolkataLocal("2026-12-21T04:30:00Z")).toBe("2026-12-21T10:00");
  });
  it("derives the schedule websocket URL from the API base", () => {
    expect(scheduleWsUrl("http://localhost:8000/api/v1", "a b")).toBe("ws://localhost:8000/api/v1/ws/schedule?token=a%20b");
    expect(scheduleWsUrl("https://api.example.com/api/v1/", "t")).toBe("wss://api.example.com/api/v1/ws/schedule?token=t");
  });
});

describe("role visibility", () => {
  it("staff see scheduling management, instructor and learner see only permitted items", () => {
    expect(navItemsForUser(makeUser("office_staff")).map((i) => i.label)).toContain("Vehicles");
    const ins = navItemsForUser(makeUser("instructor")).map((i) => i.label);
    expect(ins).toContain("Scheduling"); expect(ins).not.toContain("Vehicles"); expect(ins).not.toContain("Learners");
    const learner = navItemsForUser(makeUser("learner", "l1")).map((i) => i.label);
    expect(learner).toContain("My Schedule"); expect(learner).not.toContain("Instructors");
  });
});

describe("scheduling page", () => {
  it("renders summary cards, legend and calendar events in Asia/Kolkata with all views", async () => {
    render(<SchedulingPage />, { wrapper });
    expect(await screen.findByText("Today's lessons")).toBeInTheDocument();
    expect(await screen.findByText("Pending confirmations")).toBeInTheDocument();
    expect(screen.getByText("Conflicts needing attention")).toBeInTheDocument();
    const calendar = await screen.findByTestId("fullcalendar");
    expect(calendar).toHaveAttribute("data-timezone", "Asia/Kolkata");
    expect(calendar.getAttribute("data-views")).toContain("timeGridDay");
    expect(calendar.getAttribute("data-views")).toContain("dayGridMonth");
    expect(calendar.getAttribute("data-views")).toContain("listWeek");
    expect(within(calendar).getByText(/Anjali Menon · Priya Nair/)).toBeInTheDocument();
    expect(screen.getByLabelText(/status legend/i)).toHaveTextContent("No Show");
    await waitFor(() => expect(bookingService.list).toHaveBeenCalledWith(
      expect.objectContaining({ start_datetime: expect.any(String) })));
  });
  it("filters by status and searches learners, and switches view mode", async () => {
    render(<SchedulingPage />, { wrapper });
    await screen.findByTestId("fullcalendar");
    await userEvent.selectOptions(screen.getByLabelText(/filter by status/i), "confirmed");
    await waitFor(() => expect(bookingService.list).toHaveBeenCalledWith(expect.objectContaining({ status: "confirmed" })));
    await userEvent.type(screen.getByLabelText(/search learner/i), "Anjali");
    await waitFor(() => expect(bookingService.list).toHaveBeenCalledWith(expect.objectContaining({ search: "Anjali" })), { timeout: 3000 });
    await userEvent.selectOptions(screen.getByLabelText(/view mode/i), "vehicle");
    expect(await screen.findByText(/KL 39 A 1234 · Anjali Menon/)).toBeInTheDocument();
  });
  it("slot click opens prefilled booking form; event click opens detail", async () => {
    render(<SchedulingPage />, { wrapper });
    const calendar = await screen.findByTestId("fullcalendar");
    await userEvent.click(within(calendar).getByText("Simulate slot click"));
    expect(await screen.findByRole("dialog", { name: /create booking/i })).toBeInTheDocument();
    expect((screen.getByLabelText(/date and time/i) as HTMLInputElement).value).toBe("2026-12-22T10:00");
    await userEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    await userEvent.click(within(calendar).getByText(/Anjali Menon · Priya Nair/));
    expect(await screen.findByText("Lesson balance")).toBeInTheDocument();
    expect(screen.getByText(/9 remaining/)).toBeInTheDocument();
  });
  it("learner sees own schedule without create or staff filters", async () => {
    useAuthStore.setState({ user: makeUser("learner", "l1") });
    render(<SchedulingPage />, { wrapper });
    expect(await screen.findByText("My Schedule")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /create booking/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/filter by instructor/i)).not.toBeInTheDocument();
  });
  it("responsive summary grid collapses on mobile", async () => {
    const { container } = render(<SchedulingPage />, { wrapper });
    await screen.findByText("Today's lessons");
    expect(container.querySelector(".grid-cols-2")).not.toBeNull();
  });
});

describe("booking form", () => {
  it("shows available and unavailable instructors/vehicles with reasons, course and balance", async () => {
    render(<BookingForm initial={{ learnerId: "l1", learnerName: "Anjali Menon" }} onCancel={() => {}} onSuccess={() => {}} />, { wrapper });
    expect(await screen.findByText(/60 min lesson/)).toBeInTheDocument();
    expect(screen.getByText(/9 remaining/)).toBeInTheDocument();
    expect(await screen.findByText("Already booked at this time")).toBeInTheDocument();
    expect(screen.getByText("Under maintenance")).toBeInTheDocument();
    expect(screen.getAllByText("Available").length).toBeGreaterThanOrEqual(2);
  });
  it("validates instructor/vehicle selection", async () => {
    render(<BookingForm initial={{ learnerId: "l1" }} onCancel={() => {}} onSuccess={() => {}} />, { wrapper });
    await screen.findByText("Already booked at this time");
    await userEvent.click(screen.getByRole("button", { name: /create booking/i }));
    expect(await screen.findByText(/select an available instructor/i)).toBeInTheDocument();
    expect(bookingService.create).not.toHaveBeenCalled();
  });
  it("preference warning requires explicit override with reason, then submits", async () => {
    vi.mocked(availabilityService.check).mockResolvedValue({
      ...availability,
      instructors: [{ instructor: { ...instructor, id: "i2", full_name: "Ravi Kumar", gender: "male" }, available: true, reasons: [] }],
      preference_warning: "No woman instructor is available at this time.",
      alternative_slots: [{ start_datetime: "2026-12-22T04:30:00Z", end_datetime: "2026-12-22T05:30:00Z", instructor_ids: ["i1"], vehicle_ids: ["v1"], matches_preference: true, preference_note: null }],
    } as never);
    vi.mocked(bookingService.create).mockResolvedValue(booking as never);
    const onSuccess = vi.fn();
    render(<BookingForm initial={{ learnerId: "l1" }} onCancel={() => {}} onSuccess={onSuccess} />, { wrapper });
    expect(await screen.findByText(/no woman instructor is available/i)).toBeInTheDocument();
    expect(screen.getByText(/alternative slots/i)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/instructor ravi kumar/i));
    await userEvent.click(screen.getByLabelText(/vehicle kl 39/i));
    await userEvent.click(screen.getByRole("button", { name: /create booking/i }));
    expect(await screen.findByText(/does not match the learner's instructor preference/i)).toBeInTheDocument();
    expect(bookingService.create).not.toHaveBeenCalled();
    await userEvent.click(screen.getByLabelText(/override instructor preference/i));
    await userEvent.type(screen.getByLabelText(/override reason/i), "Learner agreed on call");
    await userEvent.click(screen.getByRole("button", { name: /create booking/i }));
    await waitFor(() => expect(bookingService.create).toHaveBeenCalledWith(expect.objectContaining({
      learner_id: "l1", instructor_id: "i2", vehicle_id: "v1",
      override_preference: true, override_reason: "Learner agreed on call",
    })));
    expect(onSuccess).toHaveBeenCalled();
  });
  it("shows backend conflict errors", async () => {
    vi.mocked(bookingService.create).mockRejectedValue({
      isAxiosError: true, response: { status: 409, data: { detail: "Instructor already has a lesson at this time" } },
    });
    render(<BookingForm initial={{ learnerId: "l1" }} onCancel={() => {}} onSuccess={() => {}} />, { wrapper });
    await userEvent.click(await screen.findByLabelText(/instructor priya nair/i));
    await userEvent.click(screen.getByLabelText(/vehicle kl 39 a 1234/i));
    await userEvent.click(screen.getByRole("button", { name: /create booking/i }));
    expect(await screen.findByText(/booking conflict: instructor already has a lesson/i)).toBeInTheDocument();
  });
});

describe("booking detail actions", () => {
  it("staff can confirm, and cancel with a reason; history is shown", async () => {
    vi.mocked(bookingService.update).mockResolvedValue({ ...booking, status: "confirmed" } as never);
    vi.mocked(bookingService.cancel).mockResolvedValue({ ...booking, status: "cancelled" } as never);
    render(<BookingDetail bookingId="b1" onClose={() => {}} onChanged={() => {}} />, { wrapper });
    expect(await screen.findByText("Booking created")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /confirm booking/i }));
    await waitFor(() => expect(bookingService.update).toHaveBeenCalledWith("b1", { status: "confirmed" }));
    await userEvent.click(screen.getByRole("button", { name: /cancel booking/i }));
    const dialog = await screen.findByRole("dialog", { name: /cancel booking/i });
    await userEvent.type(within(dialog).getByLabelText(/cancellation reason/i), "Learner unwell");
    await userEvent.click(within(dialog).getByRole("button", { name: /cancel booking/i }));
    await waitFor(() => expect(bookingService.cancel).toHaveBeenCalledWith("b1", "Learner unwell"));
  });
  it("reschedule submits the new Kolkata time", async () => {
    vi.mocked(bookingService.reschedule).mockResolvedValue(booking as never);
    render(<BookingDetail bookingId="b1" onClose={() => {}} onChanged={() => {}} />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: /^reschedule$/i }));
    const dialog = await screen.findByRole("dialog", { name: /reschedule booking/i });
    const input = within(dialog).getByLabelText(/new date and time/i) as HTMLInputElement;
    await userEvent.clear(input);
    await userEvent.type(input, "2026-12-23T11:00");
    await userEvent.click(within(dialog).getByRole("button", { name: /check availability/i }));
    expect(await within(dialog).findByText(/Priya Nair available/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: /reschedule booking/i }));
    await waitFor(() => expect(bookingService.reschedule).toHaveBeenCalledWith("b1",
      expect.objectContaining({ new_start_datetime: "2026-12-23T11:00:00+05:30" })));
  });
  it("learner can only request cancellation", async () => {
    useAuthStore.setState({ user: makeUser("learner", "l1") });
    render(<BookingDetail bookingId="b1" onClose={() => {}} onChanged={() => {}} />, { wrapper });
    expect(await screen.findByRole("button", { name: /request cancellation/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /confirm booking/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mark completed/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^reschedule$/i })).not.toBeInTheDocument();
  });
  it("instructor can complete and no-show but not confirm", async () => {
    useAuthStore.setState({ user: makeUser("instructor") });
    vi.mocked(bookingService.complete).mockResolvedValue(booking as never);
    render(<BookingDetail bookingId="b1" onClose={() => {}} onChanged={() => {}} />, { wrapper });
    expect(await screen.findByRole("button", { name: /mark completed/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /no-show/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /confirm booking/i })).not.toBeInTheDocument();
  });
});

describe("instructors page", () => {
  it("lists, searches, shows gender to staff, and approves leave from detail", async () => {
    vi.mocked(instructorService.updateLeave).mockResolvedValue({} as never);
    render(<InstructorsPage />, { wrapper });
    expect(await screen.findByText("Priya Nair")).toBeInTheDocument();
    expect(screen.getByText("Gender (staff)")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/search instructors/i), "Priya");
    await waitFor(() => expect(instructorService.list).toHaveBeenCalledWith(expect.objectContaining({ search: "Priya" })), { timeout: 3000 });
    await userEvent.click(screen.getByText("Priya Nair"));
    expect(await screen.findByText(/weekly availability/i)).toBeInTheDocument();
    expect(screen.getByText("Lunch", { exact: false })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^approve$/i }));
    await waitFor(() => expect(instructorService.updateLeave).toHaveBeenCalledWith("i1", "lv1", { approval_status: "approved" }));
  });
  it("adds an instructor with qualifications", async () => {
    vi.mocked(instructorService.create).mockResolvedValue(instructor as never);
    render(<InstructorsPage />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: /add instructor/i }));
    const dialog = await screen.findByRole("dialog", { name: /add instructor/i });
    await userEvent.type(within(dialog).getByLabelText(/full name/i), "Meera Das");
    await userEvent.click(within(dialog).getByLabelText(/two-wheeler/i));
    await userEvent.click(within(dialog).getByRole("button", { name: /add instructor/i }));
    await waitFor(() => expect(instructorService.create).toHaveBeenCalledWith(
      expect.objectContaining({ full_name: "Meera Das", vehicle_types: expect.arrayContaining(["car", "two_wheeler"]) })));
  });
});

describe("vehicles page", () => {
  it("labels placeholder vehicles, filters, and changes status from detail", async () => {
    vi.mocked(vehicleService.setStatus).mockResolvedValue(vehicle as never);
    render(<VehiclesPage />, { wrapper });
    expect(await screen.findByText("Placeholder / sample")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/filter by status/i), "under_maintenance");
    await waitFor(() => expect(vehicleService.list).toHaveBeenCalledWith(expect.objectContaining({ status: "under_maintenance" })));
    await userEvent.click(screen.getByText("KL 39 A 1234"));
    expect(await screen.findByRole("heading", { name: /upcoming bookings/i })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/change operational status/i), "under_maintenance");
    await userEvent.click(screen.getByRole("button", { name: /update status/i }));
    await waitFor(() => expect(vehicleService.setStatus).toHaveBeenCalledWith("v1", "under_maintenance"));
  });
});

describe("learner scheduling section", () => {
  it("shows balance cards and history tabs", async () => {
    render(<LearnerSchedulingSection learnerId="l1" learnerName="Anjali Menon" />, { wrapper });
    expect(await screen.findByText("9 remaining")).toBeInTheDocument();
    expect(screen.getByText(/4 completed/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /cancelled/i }));
    expect(await screen.findByText(/BKG-0003/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /extra lessons/i }));
    expect(await screen.findByText(/BKG-0005/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /book lesson/i })).toBeInTheDocument();
  });
  it("learner sees own section without book action or staff-only preference fields", async () => {
    useAuthStore.setState({ user: makeUser("learner", "l1") });
    vi.mocked(learnerSchedulingService.preferences).mockResolvedValue(
      { ...preferences, preferred_instructor_gender: null, special_notes: null } as never);
    render(<LearnerSchedulingSection learnerId="l1" learnerName="Anjali Menon" />, { wrapper });
    expect(await screen.findByText("9 remaining")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /book lesson/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /preferences/i }));
    expect(await screen.findByText(/instructor preferences and special notes are recorded by the office/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/preferred instructor gender/i)).not.toBeInTheDocument();
  });
});

describe("notifications page", () => {
  it("labels mock delivery, filters, marks read and retries", async () => {
    vi.mocked(notificationService.markRead).mockResolvedValue(notification as never);
    vi.mocked(notificationService.retry).mockResolvedValue(notification as never);
    render(<NotificationsPage />, { wrapper });
    expect(await screen.findByText(/external delivery \(email \/ whatsapp \/ sms\) is/i)).toBeInTheDocument();
    expect(screen.getByText("Mock — not sent")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/filter by channel/i), "whatsapp");
    await waitFor(() => expect(notificationService.list).toHaveBeenCalledWith(expect.objectContaining({ channel: "whatsapp" })));
    await userEvent.click(screen.getByRole("button", { name: /mark notification as read/i }));
    await waitFor(() => expect(notificationService.markRead).toHaveBeenCalledWith("n1"));
    await userEvent.click(screen.getByRole("button", { name: /retry notification/i }));
    await waitFor(() => expect(notificationService.retry).toHaveBeenCalledWith("n1"));
  });
  it("staff can edit templates", async () => {
    vi.mocked(notificationService.templates).mockResolvedValue([
      { template_key: "lesson_reminder", channel: "whatsapp", subject: "Reminder", body: "Hi {{learner_name}}" },
    ] as never);
    vi.mocked(notificationService.updateTemplates).mockResolvedValue({} as never);
    render(<NotificationsPage />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: /edit templates/i }));
    const body = await screen.findByLabelText(/message body/i);
    fireEvent.change(body, { target: { value: "Lesson tomorrow, {{learner_name}}" } });
    await userEvent.click(screen.getByRole("button", { name: /save templates/i }));
    await waitFor(() => expect(notificationService.updateTemplates).toHaveBeenCalledWith([
      expect.objectContaining({ template_key: "lesson_reminder", body: "Lesson tomorrow, {{learner_name}}" }),
    ]));
  });
});
