"use client";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { instructorService } from "@/services/scheduling";
import { toast } from "@/stores/toast";
import type { Booking, Instructor, InstructorAvailability } from "@/types/scheduling";
import { WEEKDAYS, formatKolkata, kolkataLocalToISO, nowKolkataLocal } from "@/utils/scheduling";
import { formatPhone, getApiError, labelize } from "@/utils/format";
import { Button, DetailRow, ErrorState, Input, Select, Skeleton, StatusPill } from "@/components/ui/primitives";
import { CheckboxField, FormError, FormField } from "@/components/forms/fields";
import { BookingTable } from "./booking-table";

function defaultWeek(existing: InstructorAvailability[]): InstructorAvailability[] {
  return WEEKDAYS.map((_, weekday) => {
    const found = existing.find((a) => a.weekday === weekday);
    return found
      ? { weekday, start_time: found.start_time.slice(0, 5), end_time: found.end_time.slice(0, 5), is_available: found.is_available }
      : { weekday, start_time: "08:00", end_time: "18:00", is_available: weekday < 6 };
  });
}

export function InstructorDetail({ instructor, staff, isSelf, onChanged, onSelectBooking }: {
  instructor: Instructor; staff: boolean; isSelf: boolean;
  onChanged: () => void; onSelectBooking: (b: Booking) => void;
}) {
  const [week, setWeek] = useState<InstructorAvailability[]>(() => defaultWeek(instructor.availability ?? []));
  const [error, setError] = useState<string | null>(null);
  const schedule = useQuery({
    queryKey: ["instructor-schedule", instructor.id],
    queryFn: () => instructorService.schedule(instructor.id, { page: 1, page_size: 50 }),
  });
  const upcoming = (schedule.data ?? [])
    .filter((b) => new Date(b.end_datetime) >= new Date() && ["scheduled", "confirmed", "rescheduled"].includes(b.status))
    .sort((a, b) => a.start_datetime.localeCompare(b.start_datetime));

  const saveAvailability = useMutation({
    mutationFn: () => instructorService.setAvailability(instructor.id,
      week.map((d) => ({ ...d, start_time: `${d.start_time}:00`, end_time: `${d.end_time}:00` }))),
    onSuccess: () => { toast.success("Weekly availability saved."); onChanged(); },
    onError: (e) => setError(getApiError(e).detail),
  });

  return (
    <div className="space-y-6">
      {error ? <FormError message={error} /> : null}
      <dl className="divide-y divide-slate-100">
        <DetailRow label="Code" value={instructor.instructor_code} />
        <DetailRow label="Contact" value={instructor.contact_number ? formatPhone(instructor.contact_number) : null} />
        <DetailRow label="Email" value={instructor.email} />
        {staff ? <DetailRow label="Gender (staff only)" value={instructor.gender ? labelize(instructor.gender) : null} /> : null}
        <DetailRow label="Qualification" value={instructor.qualification} />
        <DetailRow label="Vehicle types" value={instructor.vehicle_types.map(labelize).join(", ") || null} />
        <DetailRow label="Status" value={instructor.is_active ? "Active" : "Inactive"} />
        <DetailRow label="Upcoming lessons" value={String(instructor.upcoming_lessons_count)} />
      </dl>

      <section aria-label="Weekly availability">
        <h3 className="mb-2 font-semibold text-slate-900">Weekly availability (Asia/Kolkata)</h3>
        {staff ? (
          <>
            <div className="space-y-2">
              {week.map((day, idx) => (
                <div key={day.weekday} className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="w-24 font-medium text-slate-700">{WEEKDAYS[day.weekday]}</span>
                  <CheckboxField label="Available" htmlFor={`avail_${day.weekday}`} checked={day.is_available}
                    onChange={(e) => setWeek((w) => w.map((d, i) => i === idx ? { ...d, is_available: e.target.checked } : d))} />
                  <Input aria-label={`${WEEKDAYS[day.weekday]} start time`} type="time" className="w-32" value={day.start_time}
                    disabled={!day.is_available}
                    onChange={(e) => setWeek((w) => w.map((d, i) => i === idx ? { ...d, start_time: e.target.value } : d))} />
                  <span aria-hidden>–</span>
                  <Input aria-label={`${WEEKDAYS[day.weekday]} end time`} type="time" className="w-32" value={day.end_time}
                    disabled={!day.is_available}
                    onChange={(e) => setWeek((w) => w.map((d, i) => i === idx ? { ...d, end_time: e.target.value } : d))} />
                </div>
              ))}
            </div>
            <Button className="mt-3" loading={saveAvailability.isPending} onClick={() => { setError(null); saveAvailability.mutate(); }}>
              Save availability
            </Button>
          </>
        ) : (
          <ul className="space-y-1 text-sm text-slate-700">
            {week.map((day) => (
              <li key={day.weekday}>{WEEKDAYS[day.weekday]}: {day.is_available ? `${day.start_time} – ${day.end_time}` : "Not available"}</li>
            ))}
          </ul>
        )}
      </section>

      <BreaksSection instructor={instructor} staff={staff} onChanged={onChanged} onError={setError} />
      <LeaveSection instructor={instructor} staff={staff} isSelf={isSelf} onChanged={onChanged} onError={setError} />

      <section aria-label="Instructor schedule">
        <h3 className="mb-2 font-semibold text-slate-900">Upcoming lessons</h3>
        {schedule.isLoading ? <Skeleton className="h-24 w-full" />
          : schedule.isError ? <ErrorState message={getApiError(schedule.error).detail} onRetry={() => schedule.refetch()} />
          : <BookingTable bookings={upcoming} emptyTitle="No upcoming lessons" onSelect={onSelectBooking} />}
      </section>
    </div>
  );
}

function BreaksSection({ instructor, staff, onChanged, onError }: {
  instructor: Instructor; staff: boolean; onChanged: () => void; onError: (m: string) => void;
}) {
  const [weekday, setWeekday] = useState("0");
  const [start, setStart] = useState("13:00");
  const [end, setEnd] = useState("14:00");
  const [reason, setReason] = useState("");
  const add = useMutation({
    mutationFn: () => instructorService.addBreak(instructor.id, {
      weekday: Number(weekday), start_time: `${start}:00`, end_time: `${end}:00`, reason: reason.trim() || null,
    }),
    onSuccess: () => { toast.success("Break added."); setReason(""); onChanged(); },
    onError: (e) => onError(getApiError(e).detail),
  });
  const remove = useMutation({
    mutationFn: (breakId: string) => instructorService.deleteBreak(instructor.id, breakId),
    onSuccess: () => { toast.success("Break removed."); onChanged(); },
    onError: (e) => onError(getApiError(e).detail),
  });
  return (
    <section aria-label="Breaks">
      <h3 className="mb-2 font-semibold text-slate-900">Breaks</h3>
      {(instructor.breaks ?? []).length === 0 ? <p className="text-sm text-slate-500">No breaks recorded.</p> : (
        <ul className="space-y-2 text-sm">
          {instructor.breaks.map((b, i) => (
            <li key={b.id ?? i} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
              <span className="flex-1">{b.break_date ?? (b.weekday !== null && b.weekday !== undefined ? WEEKDAYS[b.weekday] : "Daily")} · {b.start_time.slice(0, 5)} – {b.end_time.slice(0, 5)}{b.reason ? ` · ${b.reason}` : ""}</span>
              {staff && b.id ? (
                <Button variant="ghost" className="px-2 py-1" loading={remove.isPending}
                  aria-label="Delete break" onClick={() => remove.mutate(b.id!)}><Trash2 className="h-4 w-4" /></Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {staff ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-5">
          <FormField label="Day" htmlFor="break_weekday">
            <Select id="break_weekday" value={weekday} onChange={(e) => setWeekday(e.target.value)}>
              {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </Select></FormField>
          <FormField label="Start" htmlFor="break_start"><Input id="break_start" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></FormField>
          <FormField label="End" htmlFor="break_end"><Input id="break_end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></FormField>
          <FormField label="Reason" htmlFor="break_reason"><Input id="break_reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lunch" /></FormField>
          <div className="flex items-end"><Button variant="secondary" loading={add.isPending} onClick={() => add.mutate()}><Plus className="h-4 w-4" /> Add break</Button></div>
        </div>
      ) : null}
    </section>
  );
}

function LeaveSection({ instructor, staff, isSelf, onChanged, onError }: {
  instructor: Instructor; staff: boolean; isSelf: boolean;
  onChanged: () => void; onError: (m: string) => void;
}) {
  const [start, setStart] = useState(nowKolkataLocal(24 * 60));
  const [end, setEnd] = useState(nowKolkataLocal(48 * 60));
  const [reason, setReason] = useState("");
  const add = useMutation({
    mutationFn: () => instructorService.addLeave(instructor.id, {
      start_datetime: kolkataLocalToISO(start), end_datetime: kolkataLocalToISO(end),
      reason: reason.trim() || null,
    }),
    onSuccess: () => { toast.success(staff ? "Leave recorded." : "Leave request sent for approval."); setReason(""); onChanged(); },
    onError: (e) => onError(getApiError(e).detail),
  });
  const decide = useMutation({
    mutationFn: ({ leaveId, status }: { leaveId: string; status: string }) =>
      instructorService.updateLeave(instructor.id, leaveId, { approval_status: status }),
    onSuccess: () => { toast.success("Leave updated."); onChanged(); },
    onError: (e) => onError(getApiError(e).detail),
  });
  return (
    <section aria-label="Leave">
      <h3 className="mb-2 font-semibold text-slate-900">Leave</h3>
      {(instructor.leave ?? []).length === 0 ? <p className="text-sm text-slate-500">No leave recorded. Only approved leave blocks bookings.</p> : (
        <ul className="space-y-2 text-sm">
          {instructor.leave.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
              <span className="flex-1">{formatKolkata(l.start_datetime)} – {formatKolkata(l.end_datetime)} IST{l.reason ? ` · ${l.reason}` : ""}</span>
              <StatusPill status={l.approval_status} />
              {staff && l.approval_status === "pending" ? (
                <>
                  <Button variant="secondary" className="px-2 py-1" loading={decide.isPending} onClick={() => decide.mutate({ leaveId: l.id, status: "approved" })}>Approve</Button>
                  <Button variant="ghost" className="px-2 py-1" loading={decide.isPending} onClick={() => decide.mutate({ leaveId: l.id, status: "rejected" })}>Reject</Button>
                </>
              ) : null}
              {(staff || isSelf) && (l.approval_status === "pending" || l.approval_status === "approved") ? (
                <Button variant="ghost" className="px-2 py-1" loading={decide.isPending} onClick={() => decide.mutate({ leaveId: l.id, status: "cancelled" })}>Cancel leave</Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {staff || isSelf ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <FormField label="Leave starts (IST)" htmlFor="leave_start"><Input id="leave_start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></FormField>
          <FormField label="Leave ends (IST)" htmlFor="leave_end"><Input id="leave_end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} /></FormField>
          <FormField label="Reason" htmlFor="leave_reason"><Input id="leave_reason" value={reason} onChange={(e) => setReason(e.target.value)} /></FormField>
          <div className="flex items-end">
            <Button variant="secondary" loading={add.isPending}
              onClick={() => { if (end <= start) { onError("Leave end must be after the start."); return; } add.mutate(); }}>
              <Plus className="h-4 w-4" /> {staff ? "Add leave" : "Request leave"}
            </Button>
          </div>
        </div>
      ) : null}
      {!staff && isSelf ? <p className="mt-2 text-xs text-slate-500">Availability changes are requests: leave you add stays pending until the office approves it.</p> : null}
    </section>
  );
}
