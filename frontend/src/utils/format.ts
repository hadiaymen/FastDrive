
import axios from "axios";

/** Format integer paise as rupees with Indian digit grouping, e.g. 1050000 -> ₹10,500 */
export function formatPaise(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || Number.isNaN(paise)) return "—";
  const rupees = paise / 100;
  const hasPaise = paise % 100 !== 0;
  return "₹" + rupees.toLocaleString("en-IN", {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  });
}
export function rupeesToPaise(rupees: number): number { return Math.round(rupees * 100); }

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
export function calculateAge(dateOfBirth: string | null | undefined, now = new Date()): number | null {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
}
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "—";
  const m = phone.match(/^\+91(\d{5})(\d{5})$/);
  if (m) return `+91 ${m[1]} ${m[2]}`;
  return phone;
}
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
/** snake_case enum value -> Title Case label */
export function labelize(value: string | null | undefined): string {
  if (!value) return "—";
  const special: Record<string, string> = {
    walk_in: "Walk-in", two_wheeler: "Two-Wheeler", no_show: "No Show",
    government_id: "Government ID", office_staff: "Office Staff",
    mock_not_sent: "Mock — not sent", not_evaluated: "Not evaluated",
    recommended_for_test: "Recommended for test (internal assessment)",
    practise_specific: "Practise specific skill", guardian: "Guardian", under_maintenance: "Under maintenance",
    out_of_service: "Out of service", in_app: "In-app", whatsapp: "WhatsApp", sms: "SMS",
  };
  if (special[value]) return special[value];
  return value.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
export function cleanPayload<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === "" || v === undefined) continue;
    out[k] = v;
  }
  return out;
}
export interface ApiErrorInfo { status: number | null; detail: string; existingId: string | null; resource?: unknown; }
export function getApiError(error: unknown): ApiErrorInfo {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { detail?: unknown; existing_id?: string; resource?: unknown } | undefined;
    let detail = "Something went wrong. Please try again.";
    if (typeof data?.detail === "string") detail = data.detail;
    else if (Array.isArray(data?.detail)) {
      detail = data.detail.map((d) => {
        const item = d as { msg?: string; loc?: unknown[] };
        const field = Array.isArray(item.loc) ? String(item.loc[item.loc.length - 1]) : "";
        return field ? `${labelize(field)}: ${item.msg ?? "invalid"}` : (item.msg ?? "Invalid input");
      }).join("; ");
    } else if (!error.response) detail = "Cannot reach the server. Check that the backend is running.";
    return { status: error.response?.status ?? null, detail, existingId: data?.existing_id ?? null, resource: data?.resource };
  }
  return { status: null, detail: error instanceof Error ? error.message : "Something went wrong.", existingId: null };
}
