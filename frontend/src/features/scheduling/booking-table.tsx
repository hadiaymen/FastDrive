"use client";
import type { Booking } from "@/types/scheduling";
import { formatBookingRange } from "@/utils/scheduling";
import { EmptyState, StatusPill } from "@/components/ui/primitives";
import { DataTable } from "@/components/tables/data-table";

export function BookingTable({ bookings, emptyTitle = "No bookings", emptyMessage, onSelect }: {
  bookings: Booking[]; emptyTitle?: string; emptyMessage?: string;
  onSelect?: (booking: Booking) => void;
}) {
  if (bookings.length === 0) return <EmptyState title={emptyTitle} message={emptyMessage} />;
  return (
    <DataTable<Booking> rows={bookings} onRowClick={onSelect} columns={[
      { key: "when", header: "When (IST)", render: (b) => <span className="font-medium text-slate-900">{formatBookingRange(b)}<span className="block text-xs font-normal text-slate-400">{b.booking_code}</span></span> },
      { key: "learner", header: "Learner", render: (b) => <span>{b.learner_name}<span className="block text-xs text-slate-400">{b.course_name}</span></span> },
      { key: "instructor", header: "Instructor", render: (b) => b.instructor_name },
      { key: "vehicle", header: "Vehicle", render: (b) => b.vehicle_registration_number },
      { key: "type", header: "Type", render: (b) => <StatusPill status={b.lesson_type} /> },
      { key: "status", header: "Status", render: (b) => <StatusPill status={b.status} /> },
    ]} />
  );
}
