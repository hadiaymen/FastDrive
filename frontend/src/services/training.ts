import { api } from "./api";
import type { Paginated } from "@/types";
import type {
  AttemptResult, FeedbackPayload, GuardianAccessRequest, GuardianAccount,
  GuardianLearnerLink, InstructorDashboard, InstructorLearner, LearnerProgress,
  LearnerSkillsResponse, LessonDetail, LessonFeedback, LessonHistoryResponse,
  PracticeTest, PracticeTestHistory, ReadinessAssessment, ReadinessPendingLearner,
  ReadinessResponse, SkillAssessment, SkillAssessmentInput, SkillCategory,
  StartAttemptResponse, TheoryCategory, TheoryQuestion, TrainingDashboard,
  TrainingRecommendation, LessonHistoryItem,
} from "@/types/training";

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

export const trainingService = {
  async dashboard(): Promise<TrainingDashboard> {
    const { data } = await api.get("/training/dashboard"); return data;
  },
  async instructorDashboard(): Promise<InstructorDashboard> {
    const { data } = await api.get("/training/instructor/dashboard"); return data;
  },
  async instructorLearners(p: QueryParams = {}): Promise<Paginated<InstructorLearner>> {
    const { data } = await api.get("/training/instructor/learners", { params: params(p) });
    return asPaginated(data);
  },
  async lessonHistory(learnerId: string, p: QueryParams = {}): Promise<LessonHistoryResponse> {
    const { data } = await api.get(`/training/learners/${learnerId}/lesson-history`, { params: params(p) });
    return data;
  },
  async lessonDetail(bookingId: string): Promise<LessonDetail> {
    const { data } = await api.get(`/training/lessons/${bookingId}`); return data;
  },
  async pendingFeedback(p: QueryParams = {}): Promise<Paginated<LessonHistoryItem>> {
    const { data } = await api.get("/training/feedback/pending", { params: params(p) });
    return asPaginated(data);
  },
  async getFeedback(bookingId: string): Promise<LessonFeedback> {
    const { data } = await api.get(`/training/lessons/${bookingId}/feedback`); return data;
  },
  async createFeedback(bookingId: string, body: FeedbackPayload): Promise<LessonFeedback> {
    const { data } = await api.post(`/training/lessons/${bookingId}/feedback`, body); return data;
  },
  async updateFeedback(feedbackId: string, body: FeedbackPayload): Promise<LessonFeedback> {
    const { data } = await api.patch(`/training/feedback/${feedbackId}`, body); return data;
  },
  async learnerFeedback(learnerId: string, p: QueryParams = {}): Promise<Paginated<LessonFeedback>> {
    const { data } = await api.get(`/training/learners/${learnerId}/feedback`, { params: params(p) });
    return asPaginated(data);
  },
  async skillCategories(p: QueryParams = {}): Promise<SkillCategory[]> {
    const { data } = await api.get("/training/skills/categories", { params: params(p) });
    return asItems(data);
  },
  async createSkillCategory(body: Record<string, unknown>): Promise<SkillCategory> {
    const { data } = await api.post("/training/skills/categories", body); return data;
  },
  async updateSkillCategory(categoryId: string, body: Record<string, unknown>): Promise<SkillCategory> {
    const { data } = await api.patch(`/training/skills/categories/${categoryId}`, body); return data;
  },
  async createSkill(categoryId: string, body: Record<string, unknown>) {
    const { data } = await api.post(`/training/skills/categories/${categoryId}/skills`, body); return data;
  },
  async updateSkill(skillId: string, body: Record<string, unknown>) {
    const { data } = await api.patch(`/training/skills/${skillId}`, body); return data;
  },
  async learnerSkills(learnerId: string): Promise<LearnerSkillsResponse> {
    const { data } = await api.get(`/training/learners/${learnerId}/skills`); return data;
  },
  async createSkillAssessments(body: {
    learner_id: string; enrollment_id?: string | null; booking_id?: string | null;
    instructor_id?: string; assessments: SkillAssessmentInput[];
  }): Promise<SkillAssessment[]> {
    const { data } = await api.post("/training/skill-assessments", body);
    return asItems(data);
  },
  async skillHistory(learnerId: string, p: QueryParams = {}): Promise<Paginated<SkillAssessment>> {
    const { data } = await api.get(`/training/learners/${learnerId}/skill-history`, { params: params(p) });
    return asPaginated(data);
  },
  async progress(learnerId: string): Promise<LearnerProgress> {
    const { data } = await api.get(`/training/learners/${learnerId}/progress`); return data;
  },
  async recommendations(learnerId: string, p: QueryParams = {}): Promise<TrainingRecommendation[]> {
    const { data } = await api.get(`/training/learners/${learnerId}/recommendations`, { params: params(p) });
    return asItems(data);
  },
  async createRecommendation(learnerId: string, body: Record<string, unknown>): Promise<TrainingRecommendation> {
    const { data } = await api.post(`/training/learners/${learnerId}/recommendations`, body); return data;
  },
  async updateRecommendation(id: string, body: Record<string, unknown>): Promise<TrainingRecommendation> {
    const { data } = await api.patch(`/training/recommendations/${id}`, body); return data;
  },
  async readiness(learnerId: string): Promise<ReadinessResponse> {
    const { data } = await api.get(`/training/learners/${learnerId}/readiness`); return data;
  },
  async createReadiness(learnerId: string, body: Record<string, unknown>): Promise<ReadinessAssessment> {
    const { data } = await api.post(`/training/learners/${learnerId}/readiness`, body); return data;
  },
  async readinessPending(): Promise<ReadinessPendingLearner[]> {
    const { data } = await api.get("/training/readiness/pending"); return asItems(data);
  },
  async readinessDetail(assessmentId: string): Promise<ReadinessAssessment> {
    const { data } = await api.get(`/training/readiness/${assessmentId}`); return data;
  },
};

export const practiceTestService = {
  async categories(): Promise<TheoryCategory[]> {
    const { data } = await api.get("/practice-tests/categories"); return asItems(data);
  },
  async createCategory(body: Record<string, unknown>): Promise<TheoryCategory> {
    const { data } = await api.post("/practice-tests/categories", body); return data;
  },
  async questions(p: QueryParams = {}): Promise<Paginated<TheoryQuestion>> {
    const { data } = await api.get("/practice-tests/questions", { params: params(p) });
    return asPaginated(data);
  },
  async createQuestion(body: Record<string, unknown>): Promise<TheoryQuestion> {
    const { data } = await api.post("/practice-tests/questions", body); return data;
  },
  async updateQuestion(questionId: string, body: Record<string, unknown>): Promise<TheoryQuestion> {
    const { data } = await api.patch(`/practice-tests/questions/${questionId}`, body); return data;
  },
  async list(): Promise<PracticeTest[]> {
    const { data } = await api.get("/practice-tests"); return asItems(data);
  },
  async create(body: Record<string, unknown>): Promise<PracticeTest> {
    const { data } = await api.post("/practice-tests", body); return data;
  },
  async get(testId: string): Promise<PracticeTest> {
    const { data } = await api.get(`/practice-tests/${testId}`); return data;
  },
  async update(testId: string, body: Record<string, unknown>): Promise<PracticeTest> {
    const { data } = await api.patch(`/practice-tests/${testId}`, body); return data;
  },
  async start(testId: string): Promise<StartAttemptResponse> {
    const { data } = await api.post(`/practice-tests/${testId}/start`); return data;
  },
  async submit(attemptId: string, answers: Array<{ question_id: string; selected_option_id: string | null }>): Promise<AttemptResult> {
    const { data } = await api.post(`/practice-tests/attempts/${attemptId}/submit`, { answers }); return data;
  },
  async result(attemptId: string): Promise<AttemptResult> {
    const { data } = await api.get(`/practice-tests/attempts/${attemptId}/result`); return data;
  },
  async history(learnerId: string, p: QueryParams = {}): Promise<PracticeTestHistory> {
    const { data } = await api.get(`/learners/${learnerId}/practice-test-history`, { params: params(p) });
    return data;
  },
};

export const guardianService = {
  async createAccount(body: { email: string; full_name: string; password: string }): Promise<GuardianAccount> {
    const { data } = await api.post("/guardians/accounts", body); return data;
  },
  async createAccessRequest(body: { learner_id: string; guardian_user_id?: string; relationship?: string }): Promise<GuardianAccessRequest> {
    const { data } = await api.post("/guardians/access-requests", body); return data;
  },
  async accessRequests(p: QueryParams = {}): Promise<Paginated<GuardianAccessRequest>> {
    const { data } = await api.get("/guardians/access-requests", { params: params(p) });
    return asPaginated(data);
  },
  async approve(id: string): Promise<GuardianAccessRequest> {
    const { data } = await api.patch(`/guardians/access-requests/${id}/approve`); return data;
  },
  async revoke(id: string): Promise<GuardianAccessRequest> {
    const { data } = await api.patch(`/guardians/access-requests/${id}/revoke`); return data;
  },
  async learners(): Promise<GuardianLearnerLink[]> {
    const { data } = await api.get("/guardians/learners"); return asItems(data);
  },
};
