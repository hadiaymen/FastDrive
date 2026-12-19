import type { Booking, BookingStatus } from "@/types/scheduling";

export const SCHOOL_TIMEZONE = "Asia/Kolkata";
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Format an ISO datetime in Asia/Kolkata regardless of the viewer's timezone. */
export function formatKolkata(value: string | null | undefined, opts: Intl.DateTimeFormatOptions = {}): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    timeZone: SCHOOL_TIMEZONE, day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true, ...opts,
  });
}
export function formatKolkataTime(value: string | null | undefined): string {
  return formatKolkata(value, { day: undefined, month: undefined, year: undefined });
}
export function formatKolkataDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { timeZone: SCHOOL_TIMEZONE, weekday: "short", day: "2-digit", month: "short", year: "numeric" });
}
export function formatBookingRange(b: Pick<Booking, "start_datetime" | "end_datetime">): string {
  return `${formatKolkataDate(b.start_datetime)}, ${formatKolkataTime(b.start_datetime)} – ${formatKolkataTime(b.end_datetime)} IST`;
}

/** Convert a datetime-local value (interpreted as Asia/Kolkata wall time) to an ISO string with +05:30 offset. */
export function kolkataLocalToISO(local: string): string {
  if (!local) return "";
  const withSeconds = local.length === 16 ? `${local}:00` : local;
  return `${withSeconds}+05:30`;
}
/** Convert an ISO datetime to a datetime-local value in Asia/Kolkata wall time. */
export function isoToKolkataLocal(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SCHOOL_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
export function nowKolkataLocal(offsetMinutes = 60): string {
  return isoToKolkataLocal(new Date(Date.now() + offsetMinutes * 60_000));
}

export const BOOKING_STATUS_COLORS: Record<BookingStatus, string> = {
  scheduled: "#7c3aed", confirmed: "#059669", completed: "#0f766e",
  cancelled: "#dc2626", rescheduled: "#d97706", no_show: "#991b1b",
};
export const BOOKING_STATUSES: BookingStatus[] = ["scheduled", "confirmed", "completed", "cancelled", "rescheduled", "no_show"];
export const ACTIVE_BOOKING_STATUSES: BookingStatus[] = ["scheduled", "confirmed", "rescheduled"];

export function bookingTitle(b: Booking, mode: "all" | "instructor" | "vehicle" = "all"): string {
  if (mode === "instructor") return `${b.instructor_name} · ${b.learner_name}`;
  if (mode === "vehicle") return `${b.vehicle_registration_number} · ${b.learner_name}`;
  return `${b.learner_name} · ${b.instructor_name}`;
}

/** Derive the schedule WebSocket URL from NEXT_PUBLIC_API_URL (…/api/v1). */
export function scheduleWsUrl(apiBaseUrl: string, token: string): string {
  const base = apiBaseUrl.replace(/\/$/, "");
  const wsBase = base.replace(/^http:/, "ws:").replace(/^https:/, "wss:");
  return `${wsBase}/ws/schedule?token=${encodeURIComponent(token)}`;
}

export function isPlaceholderVehicle(v: { registration_number?: string; vehicle_code?: string; notes?: string | null; is_placeholder?: boolean }): boolean {
  if (v.is_placeholder) return true;
  const hay = `${v.registration_number ?? ""} ${v.vehicle_code ?? ""} ${v.notes ?? ""}`.toLowerCase();
  return hay.includes("placeholder") || hay.includes("sample") || hay.includes("demo");
}
