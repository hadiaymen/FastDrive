"use client";
import { useMemo, useState } from "react";
import {
  AlertTriangle, CalendarCheck2, CalendarClock, CalendarPlus, Car, Clock3,
  RefreshCw, UserCheck, XCircle,
} from "lucide-react";
import { useCourses } from "@/hooks/queries";
import { useBookings, useInstructors, useInvalidateScheduling, useSchedulingDashboard, useVehicles } from "@/hooks/scheduling";
import { useScheduleSocket } from "@/hooks/useScheduleSocket";
import { useDebounced } from "@/hooks/useDebounced";
import { useAuthStore, isAdminRole } from "@/stores/auth";
import { toast } from "@/stores/toast";
import type { Booking } from "@/types/scheduling";
import { BOOKING_STATUSES, BOOKING_STATUS_COLORS } from "@/utils/scheduling";
import { getApiError, labelize } from "@/utils/format";
import { Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from "@/components/ui/primitives";
import { FilterBar, FilterSelect, SearchInput } from "@/components/tables/data-table";
import { Dialog } from "@/components/dialogs/dialog";
import { ScheduleCalendar, type CalendarViewMode } from "@/features/scheduling/schedule-calendar";
import { BookingForm, type BookingFormInitial } from "@/features/scheduling/booking-form";
import { BookingDetail } from "@/features/scheduling/booking-detail";
import { BookingTable } from "@/features/scheduling/booking-table";

function SummaryCard({ label, value, icon: Icon, tone }: {
  label: string; value: number | undefined; icon: React.ComponentType<{ className?: string }>; tone: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" /></span>
      </div>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value ?? "—"}</p>
    </Card>
  );
}

export default function SchedulingPage() {
  const user = useAuthStore((s) => s.user);
  const staff = isAdminRole(user?.role);
  const invalidate = useInvalidateScheduling();
  useScheduleSocket(true);

  const [range, setRange] = useState<{ start: string; end: string } | null>(null);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search);
  const [instructorId, setInstructorId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [status, setStatus] = useState("");
  const [viewMode, setViewMode] = useState<CalendarViewMode>("all");
  const [createInitial, setCreateInitial] = useState<BookingFormInitial | null>(null);
  const [selected, setSelected] = useState<Booking | null>(null);

  const dashboard = useSchedulingDashboard();
  const instructors = useInstructors({ page: 1, page_size: 100 }, staff);
  const vehicles = useVehicles({ page: 1, page_size: 100 }, staff);
  const courses = useCourses();
  const bookingsQuery = useBookings({
    start_datetime: range?.start, end_datetime: range?.end,
    instructor_id: instructorId || undefined, vehicle_id: vehicleId || undefined,
    course_id: courseId || undefined, status: status || undefined,
    search: debouncedSearch || undefined, page: 1, page_size: 200,
  }, Boolean(range));
  const bookings = useMemo(() => bookingsQuery.data?.items ?? [], [bookingsQuery.data]);
  const d = dashboard.data;
  const todayBookings = d?.today_bookings ?? d?.today ?? [];
  const upcomingBookings = d?.upcoming_bookings ?? d?.upcoming ?? [];

  const openCreate = (initial: BookingFormInitial) => { if (staff) setCreateInitial(initial); };

  return (
    <div>
      <PageHeader
        title={user?.role === "learner" ? "My Schedule" : "Scheduling"}
        subtitle="Driving lessons in Asia/Kolkata time. Click a slot to book, click a lesson for details."
        action={staff ? (
          <Button onClick={() => openCreate({})}><CalendarPlus className="h-4 w-4" /> Create booking</Button>
        ) : undefined} />

      {dashboard.isLoading ? (
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4" role="status" aria-label="Loading scheduling summary">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      ) : dashboard.isError ? (
        <Card className="mb-6"><ErrorState message={getApiError(dashboard.error).detail} onRetry={() => dashboard.refetch()} /></Card>
      ) : d ? (
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Scheduling summary">
          <SummaryCard label="Today's lessons" value={d.today_lessons} icon={CalendarCheck2} tone="bg-amber-100 text-amber-800" />
          <SummaryCard label="Upcoming lessons" value={d.upcoming_lessons} icon={CalendarClock} tone="bg-sky-100 text-sky-800" />
          <SummaryCard label="Available instructors" value={d.available_instructors} icon={UserCheck} tone="bg-emerald-100 text-emerald-800" />
          <SummaryCard label="Available vehicles" value={d.available_vehicles} icon={Car} tone="bg-teal-100 text-teal-800" />
          <SummaryCard label="Pending confirmations" value={d.pending_confirmations} icon={Clock3} tone="bg-violet-100 text-violet-800" />
          <SummaryCard label="Cancelled" value={d.cancelled_lessons} icon={XCircle} tone="bg-red-100 text-red-700" />
          <SummaryCard label="Rescheduled" value={d.rescheduled_lessons} icon={RefreshCw} tone="bg-orange-100 text-orange-800" />
          <SummaryCard label="Conflicts needing attention" value={d.conflicts_requiring_attention} icon={AlertTriangle} tone="bg-red-100 text-red-700" />
        </div>
      ) : null}

      <Card>
        <FilterBar>
          <SearchInput label="Search learner" placeholder="Search learner…" value={search} onChange={setSearch} />
          {staff ? (
            <>
              <FilterSelect label="Filter by instructor" value={instructorId} onChange={setInstructorId}
                options={[{ value: "", label: "All instructors" }, ...(instructors.data?.items ?? []).map((i) => ({ value: i.id, label: i.full_name }))]} />
              <FilterSelect label="Filter by vehicle" value={vehicleId} onChange={setVehicleId}
                options={[{ value: "", label: "All vehicles" }, ...(vehicles.data?.items ?? []).map((v) => ({ value: v.id, label: v.registration_number }))]} />
            </>
          ) : null}
          <FilterSelect label="Filter by course" value={courseId} onChange={setCourseId}
            options={[{ value: "", label: "All courses" }, ...(courses.data ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
          <FilterSelect label="Filter by status" value={status} onChange={setStatus}
            options={[{ value: "", label: "All statuses" }, ...BOOKING_STATUSES.map((s) => ({ value: s, label: labelize(s) }))]} />
          <FilterSelect label="View mode" value={viewMode} onChange={(v) => setViewMode(v as CalendarViewMode)}
            options={[{ value: "all", label: "All lessons" }, { value: "instructor", label: "Instructor-wise" }, { value: "vehicle", label: "Vehicle-wise" }]} />
        </FilterBar>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-2 text-xs text-slate-600" aria-label="Status legend">
          {BOOKING_STATUSES.map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded" style={{ backgroundColor: BOOKING_STATUS_COLORS[s] }} aria-hidden />{labelize(s)}
            </span>
          ))}
          <span className="ml-auto">{bookingsQuery.isFetching ? "Refreshing…" : `${bookings.length} lesson${bookings.length === 1 ? "" : "s"} in view`}</span>
        </div>
        <div className="p-3 sm:p-4">
          {bookingsQuery.isError ? (
            <ErrorState message={getApiError(bookingsQuery.error).detail} onRetry={() => bookingsQuery.refetch()} />
          ) : (
            <ScheduleCalendar bookings={bookings} viewMode={viewMode} canCreate={staff}
              onSlotClick={(startLocal) => openCreate({ startLocal, instructorId: instructorId || undefined, vehicleId: vehicleId || undefined })}
              onBookingClick={setSelected}
              onRangeChange={(start, end) => setRange((prev) => (prev?.start === start && prev?.end === end ? prev : { start, end }))} />
          )}
          {!bookingsQuery.isLoading && bookings.length === 0 && !bookingsQuery.isError ? (
            <p className="pt-2 text-center text-sm text-slate-500">
              No lessons match these filters in the visible period.{staff ? " Click a time slot to create a booking." : ""}
            </p>
          ) : null}
        </div>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="px-4 pt-4 font-semibold text-slate-900">Today&apos;s lessons</h2>
          {dashboard.isLoading ? <div className="p-4"><Skeleton className="h-24 w-full" /></div>
            : todayBookings.length === 0 ? <EmptyState title="No lessons today" />
            : <BookingTable bookings={todayBookings} onSelect={setSelected} />}
        </Card>
        <Card>
          <h2 className="px-4 pt-4 font-semibold text-slate-900">Upcoming lessons</h2>
          {dashboard.isLoading ? <div className="p-4"><Skeleton className="h-24 w-full" /></div>
            : upcomingBookings.length === 0 ? <EmptyState title="No upcoming lessons" />
            : <BookingTable bookings={upcomingBookings.slice(0, 10)} onSelect={setSelected} />}
        </Card>
      </div>

      <Dialog open={Boolean(createInitial)} title="Create booking" onClose={() => setCreateInitial(null)} wide>
        {createInitial ? (
          <BookingForm initial={createInitial} onCancel={() => setCreateInitial(null)}
            onSuccess={(booking) => {
              setCreateInitial(null);
              toast.success(`Booking ${booking.booking_code} created for ${booking.learner_name}.`);
              invalidate();
            }} />
        ) : null}
      </Dialog>
      <Dialog open={Boolean(selected)} title={selected ? `Booking ${selected.booking_code}` : "Booking"} onClose={() => setSelected(null)} wide>
        {selected ? <BookingDetail bookingId={selected.id} onClose={() => setSelected(null)} onChanged={invalidate} /> : null}
      </Dialog>
    </div>
  );
}
