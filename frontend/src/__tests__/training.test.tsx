import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  attemptResult, feedback, guardianLink, guardianRequest, instructorDashboard,
  instructorLearner, learnerSkills, lessonItem, makeTrainingUser, pendingLessonItem,
  practiceTest, progress, readiness, staffDashboard, startPayload, theoryCategories,
  theoryHistory,
} from "./training-fixtures";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: mockPush }),
  usePathname: () => "/training",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ learnerId: "l1", bookingId: "b1", testId: "t1", attemptId: "a9", id: "l1" }),
}));
vi.mock("@/services/training", () => ({
  trainingService: {
    dashboard: vi.fn(), instructorDashboard: vi.fn(), instructorLearners: vi.fn(),
    lessonHistory: vi.fn(), lessonDetail: vi.fn(), pendingFeedback: vi.fn(),
    getFeedback: vi.fn(), createFeedback: vi.fn(), updateFeedback: vi.fn(),
    learnerFeedback: vi.fn(), skillCategories: vi.fn(), createSkillCategory: vi.fn(),
    updateSkillCategory: vi.fn(), createSkill: vi.fn(), updateSkill: vi.fn(),
    learnerSkills: vi.fn(), createSkillAssessments: vi.fn(), skillHistory: vi.fn(),
    progress: vi.fn(), recommendations: vi.fn(), createRecommendation: vi.fn(),
    updateRecommendation: vi.fn(), readiness: vi.fn(), createReadiness: vi.fn(),
    readinessPending: vi.fn(), readinessDetail: vi.fn(),
  },
  practiceTestService: {
    categories: vi.fn(), createCategory: vi.fn(), questions: vi.fn(),
    createQuestion: vi.fn(), updateQuestion: vi.fn(), list: vi.fn(),
    create: vi.fn(), get: vi.fn(), update: vi.fn(), start: vi.fn(),
    submit: vi.fn(), result: vi.fn(), history: vi.fn(),
  },
  guardianService: {
    createAccount: vi.fn(), createAccessRequest: vi.fn(), accessRequests: vi.fn(),
    approve: vi.fn(), revoke: vi.fn(), learners: vi.fn(),
  },
}));
vi.mock("@/services", () => ({
  learnerService: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn() },
  userService: { list: vi.fn(), create: vi.fn(), update: vi.fn() },
}));
vi.mock("@/services/scheduling", () => ({
  instructorService: { list: vi.fn() },
}));

import TrainingPage from "@/app/(app)/training/page";
import LearnerProgressPage from "@/app/(app)/training/learners/[learnerId]/page";
import LessonDetailPage from "@/app/(app)/training/lessons/[bookingId]/page";
import PracticeTestsPage from "@/app/(app)/practice-tests/page";
import AttemptPage from "@/app/(app)/practice-tests/attempt/[attemptId]/page";
import GuardiansPage from "@/app/(app)/guardians/page";
import { FeedbackForm } from "@/features/training/feedback-form";
import { SkillAssessmentForm } from "@/features/training/skill-assessment-form";
import { ProgressCharts } from "@/features/training/progress-charts";
import { RatingDisplay, TrendBadge } from "@/features/training/shared";
import { navItemsForUser } from "@/components/layout/sidebar";
import { guardianService, practiceTestService, trainingService } from "@/services/training";
import { learnerService, userService } from "@/services";
import { instructorService } from "@/services/scheduling";
import { useAuthStore } from "@/stores/auth";

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
const page = <T,>(items: T[]) => ({ items, total: items.length, page: 1, page_size: 20 });

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  useAuthStore.setState({ token: "tok", hydrated: true, user: makeTrainingUser("owner") });
  vi.mocked(trainingService.progress).mockResolvedValue(progress as never);
  vi.mocked(trainingService.lessonHistory).mockResolvedValue({
    ...page([lessonItem, pendingLessonItem]),
    summary: { total_completed: 6, latest_completed_at: "2026-12-18T04:30:00Z", reports_submitted: 5, reports_pending: 1 },
  } as never);
  vi.mocked(trainingService.learnerSkills).mockResolvedValue(learnerSkills as never);
  vi.mocked(trainingService.learnerFeedback).mockResolvedValue(page([feedback]) as never);
  vi.mocked(trainingService.recommendations).mockResolvedValue(progress.recommendations as never);
  vi.mocked(trainingService.readiness).mockResolvedValue(readiness as never);
  vi.mocked(trainingService.dashboard).mockResolvedValue(staffDashboard as never);
  vi.mocked(trainingService.pendingFeedback).mockResolvedValue(page([pendingLessonItem]) as never);
  vi.mocked(trainingService.readinessPending).mockResolvedValue([
    { learner_id: "l1", learner_name: "Anjali Menon", learner_code: "LRN-0001", course_name: "Car Learner", completed_lessons: 6, readiness_status: "almost_ready" },
  ] as never);
  vi.mocked(trainingService.instructorDashboard).mockResolvedValue(instructorDashboard as never);
  vi.mocked(trainingService.instructorLearners).mockResolvedValue(page([instructorLearner]) as never);
  vi.mocked(trainingService.lessonDetail).mockResolvedValue({
    lesson: lessonItem, feedback,
    skill_assessments: [{
      id: "sa1", learner_id: "l1", enrollment_id: "en1", booking_id: "b1",
      instructor_id: "i1", driving_skill_id: "sk1", rating: 4,
      observation: "Smooth stops", assessment_date: "2026-12-16T05:30:00Z",
      skill_name: "Brake control", instructor_name: "Priya Nair",
    }],
    recommendations: progress.recommendations,
  } as never);
  vi.mocked(practiceTestService.list).mockResolvedValue([practiceTest] as never);
  vi.mocked(practiceTestService.categories).mockResolvedValue(theoryCategories as never);
  vi.mocked(practiceTestService.get).mockResolvedValue(practiceTest as never);
  vi.mocked(practiceTestService.history).mockResolvedValue(theoryHistory as never);
  vi.mocked(practiceTestService.submit).mockResolvedValue(attemptResult as never);
  vi.mocked(guardianService.accessRequests).mockResolvedValue(page([guardianRequest]) as never);
  vi.mocked(guardianService.learners).mockResolvedValue([guardianLink] as never);
  vi.mocked(guardianService.approve).mockResolvedValue({ ...guardianRequest, access_status: "approved" } as never);
  vi.mocked(guardianService.revoke).mockResolvedValue({ ...guardianRequest, access_status: "revoked" } as never);
  vi.mocked(learnerService.list).mockResolvedValue(page([
    { id: "l1", learner_code: "LRN-0001", full_name: "Anjali Menon" },
  ]) as never);
  vi.mocked(userService.list).mockResolvedValue([
    makeTrainingUser("guardian"),
  ] as never);
  vi.mocked(instructorService.list).mockResolvedValue(page([
    { id: "i1", full_name: "Priya Nair", is_active: true },
  ]) as never);
});

describe("learner progress overview", () => {
  it("renders separate dimension cards with basis text and no combined overall percentage", async () => {
    render(<LearnerProgressPage />, { wrapper });
    expect(await screen.findByText(/Anjali Menon — training progress/)).toBeInTheDocument();
    expect(screen.getByText("Lessons")).toBeInTheDocument();
    expect(screen.getByText("Skills")).toBeInTheDocument();
    expect(screen.getByText("Theory (internal practice)")).toBeInTheDocument();
    expect(screen.getByText("Readiness (internal assessment)")).toBeInTheDocument();
    expect(screen.getByText(/Basis: 6 completed of 15 included lessons/)).toBeInTheDocument();
    expect(screen.getByText(/Basis: 12 of 20 applicable car skills/)).toBeInTheDocument();
    expect(screen.getByText(/Basis: 3 submitted internal practice attempts/)).toBeInTheDocument();
    expect(screen.getByText(/not combined into one score/)).toBeInTheDocument();
    expect(screen.queryByText(/overall (progress|score|percentage)/i)).not.toBeInTheDocument();
    expect(screen.getByText("Almost Ready")).toBeInTheDocument();
    expect(screen.getByText(/Practise parallel parking each lesson/)).toBeInTheDocument();
  });

  it("lesson history tab shows report status and filters", async () => {
    render(<LearnerProgressPage />, { wrapper });
    await screen.findByText(/Anjali Menon — training progress/);
    await userEvent.click(screen.getByRole("tab", { name: "Lesson History" }));
    expect(await screen.findByText("BKG-0001")).toBeInTheDocument();
    expect(await screen.findByText("BKG-0002")).toBeInTheDocument();
    expect(screen.getByText("Report pending")).toBeInTheDocument();
    expect(screen.getAllByText("Submitted").length).toBeGreaterThan(0);
    expect(screen.getByText("Reports pending")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/filter by lesson status/i), "completed");
    await waitFor(() => expect(trainingService.lessonHistory).toHaveBeenCalledWith(
      "l1", expect.objectContaining({ status: "completed" })));
  });

  it("skill tab shows current vs previous rating and trend", async () => {
    render(<LearnerProgressPage />, { wrapper });
    await screen.findByText(/Anjali Menon — training progress/);
    await userEvent.click(screen.getByRole("tab", { name: "Skill Assessment" }));
    expect(await screen.findByText("Brake control")).toBeInTheDocument();
    expect(screen.getByText("Mirror usage")).toBeInTheDocument();
    expect(screen.getByText("Improved")).toBeInTheDocument();
    expect(screen.getByText("Declined")).toBeInTheDocument();
    expect(screen.getAllByText("Not assessed").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Current rating for Brake control")).toBeInTheDocument();
    expect(screen.getByLabelText("Previous rating for Brake control")).toBeInTheDocument();
  });

  it("theory tab shows history summary and internal-practice labelling", async () => {
    render(<LearnerProgressPage />, { wrapper });
    await screen.findByText(/Anjali Menon — training progress/);
    await userEvent.click(screen.getByRole("tab", { name: "Theory Tests" }));
    expect(await screen.findByText(/not an official RTO exam/)).toBeInTheDocument();
    expect(screen.getByText("Best score")).toBeInTheDocument();
    expect(screen.getByText(/Traffic Signs: 15 of 20 correct/)).toBeInTheDocument();
    expect(screen.getByText("Traffic Signs & Rules Practice")).toBeInTheDocument();
  });

  it("feedback tab shows submitted report; private notes only for staff", async () => {
    render(<LearnerProgressPage />, { wrapper });
    await screen.findByText(/Anjali Menon — training progress/);
    await userEvent.click(screen.getByRole("tab", { name: "Instructor Feedback" }));
    expect(await screen.findByText(/Smooth gear changes/)).toBeInTheDocument();
    expect(screen.getByText(/Parent asked about test date/)).toBeInTheDocument();
  });

  it("learner role sees no staff actions on progress page", async () => {
    useAuthStore.setState({ user: makeTrainingUser("learner", "l1") });
    render(<LearnerProgressPage />, { wrapper });
    await screen.findByText(/Anjali Menon — training progress/);
    await userEvent.click(screen.getByRole("tab", { name: "Skill Assessment" }));
    await screen.findByText("Brake control");
    expect(screen.queryByRole("button", { name: /assess skills/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Instructor Feedback" }));
    expect(await screen.findByText(/Smooth gear changes/)).toBeInTheDocument();
    expect(screen.queryByText(/Parent asked about test date/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Recommendations" }));
    await screen.findByText(/Practise parallel parking/);
    expect(screen.queryByRole("button", { name: /add recommendation/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mark reviewed/i })).not.toBeInTheDocument();
  });
});

describe("charts", () => {
  it("renders charts from backend data", () => {
    render(<ProgressCharts charts={progress.charts as never} />);
    expect(screen.getByTestId("skill-trend-chart")).toBeInTheDocument();
    expect(screen.getByTestId("theory-trend-chart")).toBeInTheDocument();
    expect(screen.getByTestId("lesson-activity-chart")).toBeInTheDocument();
    expect(screen.getByText("Skill rating trend")).toBeInTheDocument();
  });
  it("shows empty states without data instead of fabricated values", () => {
    render(<ProgressCharts charts={{ skill_trend: [], theory_trend: [], lesson_activity: [] }} />);
    expect(screen.getByTestId("skill-trend-chart-empty")).toBeInTheDocument();
    expect(screen.getByText("No skill assessments yet")).toBeInTheDocument();
    expect(screen.getByText("No practice test attempts yet")).toBeInTheDocument();
    expect(screen.getByText("No completed lessons yet")).toBeInTheDocument();
  });
});

describe("feedback form", () => {
  it("blocks submit without required fields but allows draft save", async () => {
    vi.mocked(trainingService.createFeedback).mockResolvedValue({ ...feedback, report_status: "draft" } as never);
    const onDone = vi.fn();
    render(<FeedbackForm bookingId="b2" lesson={pendingLessonItem as never} existing={null} onDone={onDone} />, { wrapper });
    expect(screen.getByText(/Private notes \(staff\/instructor only/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /submit report/i }));
    expect(await screen.findByText(/complete the required fields/i)).toBeInTheDocument();
    expect(screen.getByText(/lesson outcome is required/i)).toBeInTheDocument();
    expect(screen.getByText(/strengths is required/i)).toBeInTheDocument();
    expect(trainingService.createFeedback).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/lesson objective/i), "Parking practice");
    await userEvent.click(screen.getByRole("button", { name: /save draft/i }));
    await waitFor(() => expect(trainingService.createFeedback).toHaveBeenCalledWith(
      "b2", expect.objectContaining({ report_status: "draft", lesson_objective: "Parking practice" })));
    expect(onDone).toHaveBeenCalled();
  });

  it("submits when required fields are complete", async () => {
    vi.mocked(trainingService.createFeedback).mockResolvedValue(feedback as never);
    render(<FeedbackForm bookingId="b2" lesson={pendingLessonItem as never} existing={null} />, { wrapper });
    await userEvent.selectOptions(screen.getByLabelText(/lesson outcome/i), "good");
    await userEvent.selectOptions(screen.getByLabelText(/^recommendation/i), "continue_planned");
    await userEvent.type(screen.getByLabelText(/^strengths/i), "Calm at junctions");
    await userEvent.type(screen.getByLabelText(/areas to improve/i), "Mirror checks");
    await userEvent.type(screen.getByLabelText(/instructor comments/i), "Steady progress");
    await userEvent.click(screen.getByRole("button", { name: /submit report/i }));
    await waitFor(() => expect(trainingService.createFeedback).toHaveBeenCalledWith(
      "b2", expect.objectContaining({
        report_status: "submitted", lesson_outcome: "good",
        recommendation: "continue_planned", strengths: "Calm at junctions",
      })));
  });
});

describe("skill assessment form and rating display", () => {
  it("rates skills 1-5 and Not Assessed, then submits bulk payload", async () => {
    useAuthStore.setState({ user: makeTrainingUser("instructor") });
    vi.mocked(trainingService.createSkillAssessments).mockResolvedValue([] as never);
    const onDone = vi.fn();
    render(<SkillAssessmentForm learnerId="l1" bookingId="b1" onDone={onDone} />, { wrapper });
    expect(await screen.findByText("Brake control")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /save assessments/i }));
    expect(await screen.findByText(/rate at least one skill/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Brake control rating 5" }));
    await userEvent.click(screen.getByRole("button", { name: "Mark Parallel parking not assessed" }));
    await userEvent.type(screen.getByLabelText(/observation for brake control/i), "Excellent stops");
    await userEvent.click(screen.getByRole("button", { name: /save assessments \(2\)/i }));
    await waitFor(() => expect(trainingService.createSkillAssessments).toHaveBeenCalledWith(
      expect.objectContaining({
        learner_id: "l1", booking_id: "b1",
        assessments: expect.arrayContaining([
          expect.objectContaining({ driving_skill_id: "sk1", rating: 5, observation: "Excellent stops" }),
          expect.objectContaining({ driving_skill_id: "sk3", rating: null }),
        ]),
      })));
    expect(onDone).toHaveBeenCalled();
  });

  it("rating display and trend badge render all states", () => {
    render(
      <div>
        <RatingDisplay rating={4} />
        <RatingDisplay rating={null} />
        <TrendBadge trend="improved" />
        <TrendBadge trend="declined" />
        <TrendBadge trend="unchanged" />
        <TrendBadge trend="new" />
      </div>,
    );
    expect(screen.getByText("4/5")).toBeInTheDocument();
    expect(screen.getByText("Not assessed")).toBeInTheDocument();
    expect(screen.getByText("Improved")).toBeInTheDocument();
    expect(screen.getByText("Declined")).toBeInTheDocument();
    expect(screen.getByText("Unchanged")).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
  });
});

describe("lesson detail", () => {
  it("shows feedback, assessments, recommendations and role-gated actions", async () => {
    render(<LessonDetailPage />, { wrapper });
    expect(await screen.findByText("Lesson BKG-0001")).toBeInTheDocument();
    expect(screen.getByText(/Smooth gear changes/)).toBeInTheDocument();
    expect(screen.getByText("Brake control")).toBeInTheDocument();
    expect(screen.getByText(/Practise parallel parking/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /edit feedback/i })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /assess skills/i }).length).toBeGreaterThan(0);
  });
  it("learner sees read-only lesson without private notes", async () => {
    useAuthStore.setState({ user: makeTrainingUser("learner", "l1") });
    render(<LessonDetailPage />, { wrapper });
    expect(await screen.findByText("Lesson BKG-0001")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /edit feedback/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Parent asked about test date/)).not.toBeInTheDocument();
  });
});

describe("training dashboard role variants", () => {
  it("staff see overview cards, pending reports, awaiting readiness and recent theory", async () => {
    render(<TrainingPage />, { wrapper });
    expect(await screen.findByText("Active learners in training")).toBeInTheDocument();
    expect(screen.getByText("24")).toBeInTheDocument();
    expect(screen.getAllByText("Pending lesson reports").length).toBeGreaterThan(0);
    expect(screen.getByText("Learners awaiting readiness")).toBeInTheDocument();
    expect(screen.getByText("Recent practice test activity")).toBeInTheDocument();
    expect(screen.getAllByText(/Anjali Menon/).length).toBeGreaterThan(0);
    expect(trainingService.dashboard).toHaveBeenCalled();
  });
  it("instructor sees own dashboard, pending feedback and assigned learners", async () => {
    useAuthStore.setState({ user: makeTrainingUser("instructor") });
    render(<TrainingPage />, { wrapper });
    expect(await screen.findByText("My assigned learners")).toBeInTheDocument();
    expect(screen.getByText("Pending feedback")).toBeInTheDocument();
    expect(await screen.findByText("BKG-0002")).toBeInTheDocument();
    expect(screen.getByText(/Mirror usage rated 2\/5/)).toBeInTheDocument();
    expect(screen.getAllByText("Anjali Menon").length).toBeGreaterThan(0);
    expect(trainingService.dashboard).not.toHaveBeenCalled();
  });
  it("learner sees link to own progress only", async () => {
    useAuthStore.setState({ user: makeTrainingUser("learner", "l1") });
    render(<TrainingPage />, { wrapper });
    expect(await screen.findByText("My training progress")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view my progress/i })).toHaveAttribute("href", "/training/learners/l1");
    expect(trainingService.dashboard).not.toHaveBeenCalled();
    expect(trainingService.instructorDashboard).not.toHaveBeenCalled();
  });
  it("guardian sees linked learners with progress links", async () => {
    useAuthStore.setState({ user: makeTrainingUser("guardian") });
    render(<TrainingPage />, { wrapper });
    expect(await screen.findByText("Linked learners")).toBeInTheDocument();
    expect(await screen.findByText("Anjali Menon")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view progress/i })).toHaveAttribute("href", "/training/learners/l1");
  });
  it("sidebar exposes Training/Practice Tests to all roles and Guardians to staff/guardian", () => {
    for (const role of ["owner", "office_staff", "instructor", "learner", "guardian"] as const) {
      const labels = navItemsForUser(makeTrainingUser(role, "l1")).map((i) => i.label);
      expect(labels).toContain("Training");
      expect(labels).toContain("Practice Tests");
    }
    expect(navItemsForUser(makeTrainingUser("guardian")).map((i) => i.label)).toContain("Guardians");
    expect(navItemsForUser(makeTrainingUser("owner")).map((i) => i.label)).toContain("Guardians");
    expect(navItemsForUser(makeTrainingUser("learner", "l1")).map((i) => i.label)).not.toContain("Guardians");
    expect(navItemsForUser(makeTrainingUser("instructor")).map((i) => i.label)).not.toContain("Guardians");
  });
});

describe("practice tests", () => {
  it("list shows duration, questions, pass mark and my best/latest", async () => {
    useAuthStore.setState({ user: makeTrainingUser("learner", "l1") });
    render(<PracticeTestsPage />, { wrapper });
    expect(await screen.findByText("Traffic Signs & Rules Practice")).toBeInTheDocument();
    expect(screen.getByText(/20 minutes/)).toBeInTheDocument();
    expect(screen.getByText(/15 questions/)).toBeInTheDocument();
    expect(screen.getByText(/Pass mark 60%/)).toBeInTheDocument();
    expect(screen.getByText(/best 80% · latest 73.3%/)).toBeInTheDocument();
    expect(screen.getAllByText(/not an official RTO exam/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /new test/i })).not.toBeInTheDocument();
  });

  it("staff see test/question/category management", async () => {
    render(<PracticeTestsPage />, { wrapper });
    expect(await screen.findByText("Traffic Signs & Rules Practice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /new test/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /new question/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Categories" }));
    expect(await screen.findByText("Driving Knowledge")).toBeInTheDocument();
  });

  it("test-taking flow: answer, confirm, submit calls API and shows result with review", async () => {
    useAuthStore.setState({ user: makeTrainingUser("learner", "l1") });
    window.sessionStorage.setItem("fastdrive-attempt-a9",
      JSON.stringify({ payload: startPayload, answers: {} }));
    render(<AttemptPage />, { wrapper });
    expect(await screen.findByText("What does a red traffic light mean?")).toBeInTheDocument();
    expect(screen.getByRole("timer")).toBeInTheDocument();
    expect(screen.getAllByText(/not an official RTO exam/).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByLabelText(/stop/i));
    // answers persist to sessionStorage keyed by attempt
    const stored = JSON.parse(window.sessionStorage.getItem("fastdrive-attempt-a9") ?? "{}");
    expect(stored.answers).toEqual({ q1: "o1" });
    await userEvent.click(screen.getByRole("button", { name: /go to question 2/i }));
    expect(await screen.findByText("When should you use indicators?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /submit practice test/i }));
    expect(await screen.findByText(/submit practice test\?/i)).toBeInTheDocument();
    expect(screen.getByText(/1 will be marked unanswered/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /submit answers/i }));
    await waitFor(() => expect(practiceTestService.submit).toHaveBeenCalledWith("a9", [
      { question_id: "q1", selected_option_id: "o1" },
      { question_id: "q2", selected_option_id: null },
    ]));
    expect(await screen.findByText("50%")).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("Correct")).toBeInTheDocument();
    expect(screen.getByText("Unanswered")).toBeInTheDocument();
    expect(screen.getByText(/red means stop before the stop line/i)).toBeInTheDocument();
    expect(screen.getByText(/signal before turning/i)).toBeInTheDocument();
    expect(window.sessionStorage.getItem("fastdrive-attempt-a9")).toBeNull();
  });

  it("attempt without stored payload explains it cannot resume", async () => {
    useAuthStore.setState({ user: makeTrainingUser("learner", "l1") });
    vi.mocked(practiceTestService.result).mockRejectedValue(
      Object.assign(new Error("409"), { isAxiosError: true, response: { status: 409, data: { detail: "in progress" } } }));
    render(<AttemptPage />, { wrapper });
    expect(await screen.findByText(/cannot be resumed/i)).toBeInTheDocument();
  });
});

describe("readiness", () => {
  it("shows criteria, current assessment and internal-assessment labelling", async () => {
    render(<LearnerProgressPage />, { wrapper });
    await screen.findByText(/Anjali Menon — training progress/);
    await userEvent.click(screen.getByRole("tab", { name: "Readiness" }));
    expect(await screen.findByText("Readiness criteria")).toBeInTheDocument();
    expect(screen.getByText(/internal school assessment/i)).toBeInTheDocument();
    expect(screen.getByText("6 of 15")).toBeInTheDocument();
    expect(screen.getByText(/Hazard identification/)).toBeInTheDocument();
    expect(screen.getAllByText(/Nearly there; polish parking/).length).toBeGreaterThan(0);
  });

  it("readiness form blocks recommended_for_test without safety observations, then submits", async () => {
    useAuthStore.setState({ user: makeTrainingUser("instructor") });
    vi.mocked(trainingService.createReadiness).mockResolvedValue(readiness.current as never);
    render(<LearnerProgressPage />, { wrapper });
    await screen.findByText(/Anjali Menon — training progress/);
    await userEvent.click(screen.getByRole("tab", { name: "Readiness" }));
    await userEvent.click(await screen.findByRole("button", { name: /record readiness assessment/i }));
    await userEvent.selectOptions(screen.getByLabelText(/readiness status/i), "recommended_for_test");
    await userEvent.click(screen.getByRole("button", { name: /save readiness assessment/i }));
    expect(await screen.findByText(/safety observations are required/i)).toBeInTheDocument();
    expect(trainingService.createReadiness).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/safety observations/i), "Consistent checks, safe speed");
    await userEvent.click(screen.getByRole("button", { name: /save readiness assessment/i }));
    await waitFor(() => expect(trainingService.createReadiness).toHaveBeenCalledWith(
      "l1", expect.objectContaining({
        readiness_status: "recommended_for_test",
        safety_observations: "Consistent checks, safe speed",
      })));
  });

  it("learner cannot record readiness", async () => {
    useAuthStore.setState({ user: makeTrainingUser("learner", "l1") });
    render(<LearnerProgressPage />, { wrapper });
    await screen.findByText(/Anjali Menon — training progress/);
    await userEvent.click(screen.getByRole("tab", { name: "Readiness" }));
    expect(await screen.findByText("Readiness criteria")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /record readiness/i })).not.toBeInTheDocument();
  });
});

describe("guardians", () => {
  it("staff can approve and revoke access requests", async () => {
    render(<GuardiansPage />, { wrapper });
    expect(await screen.findByText(/Priya Menon/)).toBeInTheDocument();
    expect(screen.getAllByText("Pending").length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: /approve guardian access/i }));
    await waitFor(() => expect(guardianService.approve).toHaveBeenCalledWith("ga1"));
    await userEvent.click(screen.getByRole("button", { name: /revoke guardian access/i }));
    await waitFor(() => expect(guardianService.revoke).toHaveBeenCalledWith("ga1"));
    expect(screen.getAllByText("Create guardian account").length).toBeGreaterThan(0);
    expect(screen.getByText("Link guardian to learner")).toBeInTheDocument();
  });

  it("guardian sees linked learners and request form, no staff tools", async () => {
    useAuthStore.setState({ user: makeTrainingUser("guardian") });
    render(<GuardiansPage />, { wrapper });
    expect(await screen.findByText("My linked learners")).toBeInTheDocument();
    expect(await screen.findByText("Anjali Menon")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view progress/i })).toHaveAttribute("href", "/training/learners/l1");
    expect(screen.queryByText("Create guardian account")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /approve/i })).not.toBeInTheDocument();
    const section = screen.getByText("Request access to a learner").closest("div");
    expect(section).not.toBeNull();
    expect(within(document.body).getByLabelText(/learner id/i)).toBeInTheDocument();
  });
});
