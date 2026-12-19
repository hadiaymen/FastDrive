
import { api } from "./api";
import type {
  AuditLog, Course, DashboardStats, Enrollment, EnrollmentDetail, EnrollmentForm,
  Enquiry, EnquiryDetail, Learner, LearnerDetail, LearnerDocument, Paginated, Trial, User,
} from "@/types";

export type QueryParams = Record<string, string | number | boolean | undefined | null>;
function params(p: QueryParams): QueryParams {
  const out: QueryParams = {};
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== "") out[k] = v;
  return out;
}

export const authService = {
  async login(email: string, password: string): Promise<{ access_token: string; token_type: string; user: User }> {
    const { data } = await api.post("/auth/login", { email, password });
    return data;
  },
  async logout(): Promise<void> { try { await api.post("/auth/logout"); } catch { /* stateless; ignore */ } },
  async me(): Promise<User> { const { data } = await api.get("/auth/me"); return data; },
};
export const userService = {
  async list(): Promise<Paginated<User> | User[]> { const { data } = await api.get("/users"); return data; },
  async create(body: Record<string, unknown>): Promise<User> { const { data } = await api.post("/users", body); return data; },
  async update(id: string, body: Record<string, unknown>): Promise<User> { const { data } = await api.patch(`/users/${id}`, body); return data; },
};
export const dashboardService = {
  async stats(): Promise<DashboardStats> { const { data } = await api.get("/dashboard/stats"); return data; },
};
export const enquiryService = {
  async list(p: QueryParams): Promise<Paginated<Enquiry>> { const { data } = await api.get("/enquiries", { params: params(p) }); return data; },
  async get(id: string): Promise<EnquiryDetail> { const { data } = await api.get(`/enquiries/${id}`); return data; },
  async create(body: Record<string, unknown>, force = false): Promise<Enquiry> {
    const { data } = await api.post("/enquiries", body, { params: force ? { force: true } : {} }); return data;
  },
  async update(id: string, body: Record<string, unknown>): Promise<Enquiry> { const { data } = await api.patch(`/enquiries/${id}`, body); return data; },
  async convert(id: string, body: Record<string, unknown>): Promise<Learner> { const { data } = await api.post(`/enquiries/${id}/convert`, body); return data; },
};
export const learnerService = {
  async list(p: QueryParams): Promise<Paginated<Learner>> { const { data } = await api.get("/learners", { params: params(p) }); return data; },
  async get(id: string): Promise<LearnerDetail> { const { data } = await api.get(`/learners/${id}`); return data; },
  async create(body: Record<string, unknown>, force = false): Promise<Learner> {
    const { data } = await api.post("/learners", body, { params: force ? { force: true } : {} }); return data;
  },
  async update(id: string, body: Record<string, unknown>): Promise<Learner> { const { data } = await api.patch(`/learners/${id}`, body); return data; },
};
export const trialService = {
  async list(p: QueryParams): Promise<Paginated<Trial>> { const { data } = await api.get("/trials", { params: params(p) }); return data; },
  async get(id: string): Promise<Trial> { const { data } = await api.get(`/trials/${id}`); return data; },
  async create(body: Record<string, unknown>): Promise<Trial> { const { data } = await api.post("/trials", body); return data; },
  async update(id: string, body: Record<string, unknown>): Promise<Trial> { const { data } = await api.patch(`/trials/${id}`, body); return data; },
};
export const courseService = {
  async list(): Promise<Course[]> { const { data } = await api.get("/courses"); return Array.isArray(data) ? data : data.items; },
  async get(id: string): Promise<Course> { const { data } = await api.get(`/courses/${id}`); return data; },
  async update(id: string, body: Record<string, unknown>): Promise<Course> { const { data } = await api.patch(`/courses/${id}`, body); return data; },
};
export const enrollmentService = {
  async list(p: QueryParams): Promise<Paginated<Enrollment>> { const { data } = await api.get("/enrollments", { params: params(p) }); return data; },
  async get(id: string): Promise<EnrollmentDetail> { const { data } = await api.get(`/enrollments/${id}`); return data; },
  async create(body: Record<string, unknown>): Promise<Enrollment> { const { data } = await api.post("/enrollments", body); return data; },
  async update(id: string, body: Record<string, unknown>): Promise<Enrollment> { const { data } = await api.patch(`/enrollments/${id}`, body); return data; },
  async generateForm(id: string): Promise<EnrollmentForm> { const { data } = await api.post(`/enrollments/${id}/form`); return data; },
  async getForm(id: string): Promise<EnrollmentForm> { const { data } = await api.get(`/enrollments/${id}/form`); return data; },
  async sign(id: string, body: { signature_data_url?: string; consent: boolean; signer_name: string }): Promise<unknown> {
    const { data } = await api.post(`/enrollments/${id}/sign`, body); return data;
  },
};
export const documentService = {
  async listAll(p: QueryParams): Promise<Paginated<LearnerDocument>> { const { data } = await api.get("/documents", { params: params(p) }); return data; },
  async listForLearner(learnerId: string): Promise<LearnerDocument[]> {
    const { data } = await api.get(`/learners/${learnerId}/documents`);
    return Array.isArray(data) ? data : data.items;
  },
  async upload(learnerId: string, file: File, documentType: string): Promise<LearnerDocument> {
    const form = new FormData(); form.append("file", file); form.append("document_type", documentType);
    const { data } = await api.post(`/learners/${learnerId}/documents`, form, { headers: { "Content-Type": "multipart/form-data" } });
    return data;
  },
  async replace(id: string, file: File): Promise<LearnerDocument> {
    const form = new FormData(); form.append("file", file);
    const { data } = await api.post(`/documents/${id}/replace`, form, { headers: { "Content-Type": "multipart/form-data" } });
    return data;
  },
  async update(id: string, body: Record<string, unknown>): Promise<LearnerDocument> { const { data } = await api.patch(`/documents/${id}`, body); return data; },
  async remove(id: string): Promise<void> { await api.delete(`/documents/${id}`); },
  /** Fetch through the authorized endpoint as a blob (Bearer header required). */
  async fetchBlob(id: string, disposition: "inline" | "attachment"): Promise<Blob> {
    const { data } = await api.get(`/documents/${id}/download`, { params: { disposition }, responseType: "blob" });
    return data as Blob;
  },
};
export const auditService = {
  async list(p: QueryParams): Promise<Paginated<AuditLog>> { const { data } = await api.get("/audit-logs", { params: params(p) }); return data; },
};
// Spec §12 naming aliases
export const enquiry_service = enquiryService;

export * from "./scheduling";
