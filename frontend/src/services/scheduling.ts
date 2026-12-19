import { api } from "./api";
import type { Paginated } from "@/types";
import type {
  AppNotification, AvailabilityResponse, Booking, BookingHistoryEntry, Instructor,
  LearnerPreferences, LessonBalance, NotificationTemplate, SchedulingDashboard,
  SchedulingSettings, Vehicle,
} from "@/types/scheduling";

export type QueryParams = Record<string, string | number | boolean | undefined | null>;
function params(p: QueryParams): QueryParams {
  const out: QueryParams = {};
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== "") out[k] = v;
  return out;
}
function asItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && Array.isArray((data as { items?: unknown }).items)) {
    return (data as { items: T[] }).items;
  }
  return [];
}
function asPaginated<T>(data: unknown): Paginated<T> {
  if (Array.isArray(data)) return { items: data as T[], total: data.length, page: 1, page_size: data.length || 20 };
  return data as Paginated<T>;
}

export const instructorService = {
  async list(p: QueryParams = {}): Promise<Paginated<Instructor>> {
    const { data } = await api.get("/instructors", { params: params(p) }); return asPaginated(data);
  },
  async get(id: string): Promise<Instructor> { const { data } = await api.get(`/instructors/${id}`); return data; },
  async create(body: Record<string, unknown>): Promise<Instructor> { const { data } = await api.post("/instructors", body); return data; },
  async update(id: string, body: Record<string, unknown>): Promise<Instructor> { const { data } = await api.patch(`/instructors/${id}`, body); return data; },
  async setAvailability(id: string, availability: unknown[]): Promise<Instructor> {
    const { data } = await api.put(`/instructors/${id}/availability`, { availability }); return data;
  },
  async addBreak(id: string, body: Record<string, unknown>): Promise<unknown> {
    const { data } = await api.post(`/instructors/${id}/breaks`, body); return data;
  },
  async deleteBreak(id: string, breakId: string): Promise<void> { await api.delete(`/instructors/${id}/breaks/${breakId}`); },
  async listLeave(id: string): Promise<Instructor["leave"]> {
    const { data } = await api.get(`/instructors/${id}/leave`); return asItems(data);
  },
  async addLeave(id: string, body: Record<string, unknown>): Promise<unknown> {
    const { data } = await api.post(`/instructors/${id}/leave`, body); return data;
  },
  async updateLeave(id: string, leaveId: string, body: Record<string, unknown>): Promise<unknown> {
    const { data } = await api.patch(`/instructors/${id}/leave/${leaveId}`, body); return data;
  },
  async schedule(id: string, p: QueryParams = {}): Promise<Booking[]> {
    const { data } = await api.get(`/instructors/${id}/schedule`, { params: params(p) }); return asItems(data);
  },
};

export const vehicleService = {
  async list(p: QueryParams = {}): Promise<Paginated<Vehicle>> {
    const { data } = await api.get("/vehicles", { params: params(p) }); return asPaginated(data);
  },
  async get(id: string): Promise<Vehicle> { const { data } = await api.get(`/vehicles/${id}`); return data; },
  async create(body: Record<string, unknown>): Promise<Vehicle> { const { data } = await api.post("/vehicles", body); return data; },
  async update(id: string, body: Record<string, unknown>): Promise<Vehicle> { const { data } = await api.patch(`/vehicles/${id}`, body); return data; },
  async setStatus(id: string, status: string): Promise<Vehicle> {
    const { data } = await api.patch(`/vehicles/${id}/status`, { status, availability_status: status, operational_status: status });
    return data;
  },
  async schedule(id: string, p: QueryParams = {}): Promise<Booking[]> {
    const { data } = await api.get(`/vehicles/${id}/schedule`, { params: params(p) }); return asItems(data);
  },
};

export const bookingService = {
  async list(p: QueryParams = {}): Promise<Paginated<Booking>> {
    const { data } = await api.get("/bookings", { params: params(p) }); return asPaginated(data);
  },
  async get(id: string): Promise<Booking> { const { data } = await api.get(`/bookings/${id}`); return data; },
  async create(body: Record<string, unknown>): Promise<Booking> { const { data } = await api.post("/bookings", body); return data; },
  async update(id: string, body: Record<string, unknown>): Promise<Booking> { const { data } = await api.patch(`/bookings/${id}`, body); return data; },
  async cancel(id: string, reason: string): Promise<Booking> {
    const { data } = await api.post(`/bookings/${id}/cancel`, { reason }); return data;
  },
  async reschedule(id: string, body: Record<string, unknown>): Promise<Booking> {
    const { data } = await api.post(`/bookings/${id}/reschedule`, body); return data;
  },
  async complete(id: string, reason?: string): Promise<Booking> {
    const { data } = await api.post(`/bookings/${id}/complete`, reason ? { reason } : {}); return data;
  },
  async noShow(id: string, reason?: string): Promise<Booking> {
    const { data } = await api.post(`/bookings/${id}/no-show`, reason ? { reason } : {}); return data;
  },
  async history(id: string): Promise<BookingHistoryEntry[]> {
    const { data } = await api.get(`/bookings/${id}/history`); return asItems(data);
  },
};

export const availabilityService = {
  async check(p: QueryParams): Promise<AvailabilityResponse> {
    const { data } = await api.get("/availability", { params: params(p) }); return data;
  },
};

export const learnerSchedulingService = {
  async schedule(learnerId: string, p: QueryParams = {}): Promise<Booking[]> {
    const { data } = await api.get(`/learners/${learnerId}/schedule`, { params: params(p) }); return asItems(data);
  },
  async lessons(learnerId: string, p: QueryParams = {}): Promise<Booking[]> {
    const { data } = await api.get(`/learners/${learnerId}/lessons`, { params: params(p) }); return asItems(data);
  },
  async balance(learnerId: string, enrollmentId?: string): Promise<LessonBalance[]> {
    const { data } = await api.get(`/learners/${learnerId}/lesson-balance`, {
      params: params({ enrollment_id: enrollmentId }),
    });
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.items)) return data.items;
    return data ? [data as LessonBalance] : [];
  },
  async preferences(learnerId: string): Promise<LearnerPreferences> {
    const { data } = await api.get(`/learners/${learnerId}/preferences`); return data;
  },
  async updatePreferences(learnerId: string, body: Record<string, unknown>): Promise<LearnerPreferences> {
    const { data } = await api.put(`/learners/${learnerId}/preferences`, body); return data;
  },
};

export const schedulingService = {
  async dashboard(): Promise<SchedulingDashboard> {
    const { data } = await api.get("/scheduling/dashboard"); return data;
  },
  async settings(): Promise<SchedulingSettings> {
    const { data } = await api.get("/scheduling/settings"); return data;
  },
  async updateSettings(body: Record<string, unknown>): Promise<SchedulingSettings> {
    const { data } = await api.patch("/scheduling/settings", body); return data;
  },
};

export const notificationService = {
  async list(p: QueryParams = {}): Promise<Paginated<AppNotification>> {
    const { data } = await api.get("/notifications", { params: params(p) }); return asPaginated(data);
  },
  async update(id: string, body: Record<string, unknown>): Promise<AppNotification> {
    const { data } = await api.patch(`/notifications/${id}`, body); return data;
  },
  async markRead(id: string): Promise<AppNotification> {
    const { data } = await api.patch(`/notifications/${id}`, { action: "read" }); return data;
  },
  async retry(id: string): Promise<AppNotification> {
    const { data } = await api.post(`/notifications/${id}/retry`, {}); return data;
  },
  async templates(): Promise<NotificationTemplate[]> {
    const { data } = await api.get("/notification-templates");
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.items)) return data.items;
    if (data && typeof data === "object") {
      // keyed map form: { "key:channel": {...} } or { key: { channel: {...} } }
      const out: NotificationTemplate[] = [];
      for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
        if (v && typeof v === "object" && "body" in (v as Record<string, unknown>)) {
          out.push({ template_key: k, ...(v as object) } as NotificationTemplate);
        } else if (v && typeof v === "object") {
          for (const [channel, tpl] of Object.entries(v as Record<string, unknown>)) {
            if (tpl && typeof tpl === "object") out.push({ template_key: k, channel, ...(tpl as object) } as NotificationTemplate);
          }
        }
      }
      return out;
    }
    return [];
  },
  async updateTemplates(templates: NotificationTemplate[]): Promise<unknown> {
    const { data } = await api.put("/notification-templates", { items: templates.map((t) => ({ template_key: t.template_key, channel: t.channel, subject_template: t.subject ?? t.title ?? t.subject_template ?? "", body_template: t.body ?? t.body_template ?? "", is_active: t.is_active ?? true })) }); return data;
  },
};
