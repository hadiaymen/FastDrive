"use client";
import dynamic from "next/dynamic";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import luxonPlugin from "@fullcalendar/luxon3";
import type { Booking } from "@/types/scheduling";
import { BOOKING_STATUS_COLORS, SCHOOL_TIMEZONE, bookingTitle, isoToKolkataLocal } from "@/utils/scheduling";
import { labelize } from "@/utils/format";
import { Skeleton } from "@/components/ui/primitives";

// FullCalendar touches the DOM; load it client-side only.
const FullCalendar = dynamic(() => import("@fullcalendar/react"), {
  ssr: false,
  loading: () => <div role="status" aria-label="Loading calendar"><Skeleton className="h-96 w-full" /></div>,
});

export type CalendarViewMode = "all" | "instructor" | "vehicle";

export function ScheduleCalendar({ bookings, viewMode, canCreate, onSlotClick, onBookingClick, onRangeChange }: {
  bookings: Booking[];
  viewMode: CalendarViewMode;
  canCreate: boolean;
  onSlotClick: (startLocal: string) => void;
  onBookingClick: (booking: Booking) => void;
  onRangeChange: (startISO: string, endISO: string) => void;
}) {
  const events = bookings.map((b) => ({
    id: b.id,
    title: bookingTitle(b, viewMode),
    start: b.start_datetime,
    end: b.end_datetime,
    backgroundColor: BOOKING_STATUS_COLORS[b.status],
    borderColor: BOOKING_STATUS_COLORS[b.status],
    textColor: "#ffffff",
    extendedProps: { booking: b },
  }));
  return (
    <div aria-label="Lesson calendar (Asia/Kolkata)">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin, luxonPlugin]}
        initialView="timeGridWeek"
        timeZone={SCHOOL_TIMEZONE}
        headerToolbar={{
          left: "prev,next today",
          center: "title",
          right: "timeGridDay,timeGridWeek,dayGridMonth,listWeek",
        }}
        buttonText={{ today: "Today", day: "Day", week: "Week", month: "Month", list: "List" }}
        events={events}
        selectable={canCreate}
        selectMirror={canCreate}
        nowIndicator
        height="auto"
        slotMinTime="05:00:00"
        slotMaxTime="22:00:00"
        allDaySlot={false}
        firstDay={1}
        eventTimeFormat={{ hour: "numeric", minute: "2-digit", meridiem: "short" }}
        slotLabelFormat={{ hour: "numeric", minute: "2-digit", meridiem: "short" }}
        datesSet={(arg) => onRangeChange(arg.startStr, arg.endStr)}
        dateClick={(arg) => { if (canCreate) onSlotClick(isoToKolkataLocal(arg.date)); }}
        select={(arg) => { if (canCreate) onSlotClick(isoToKolkataLocal(arg.start)); }}
        eventClick={(arg) => onBookingClick(arg.event.extendedProps.booking as Booking)}
        eventContent={(arg) => {
          const b = arg.event.extendedProps.booking as Booking;
          return (
            <div className="min-w-0 px-0.5" title={`${b.learner_name} · ${b.course_name} · ${b.instructor_name} · ${b.vehicle_registration_number} · ${labelize(b.status)}`}>
              <div className="truncate text-[11px] font-semibold leading-tight">{arg.timeText} {arg.event.title}</div>
              <div className="truncate text-[10px] leading-tight opacity-90">{b.course_name} · {labelize(b.status)}</div>
            </div>
          );
        }}
        noEventsContent="No lessons in this period"
      />
    </div>
  );
}
