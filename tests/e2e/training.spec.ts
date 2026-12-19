import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { API_URL, apiToken, uniqueRun } from "./helpers";

/**
 * V3 §12 journey (27 steps, logins compressed):
 * instructor feedback → skill assessment → recommendation → learner
 * progress → learner view → theory practice test (backend-scored) →
 * readiness assessment → cross-learner access rejected.
 * Setup records (instructor/learner/enrollment/completed booking) are
 * created through the real API; every V3 action runs through the UI.
 */

async function apiJson(
  request: APIRequestContext, token: string, method: string, path: string,
  data?: Record<string, unknown>,
) {
  const res = await request.fetch(`${API_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  return { status: res.status(), body: await res.json().catch(() => ({})) };
}

function itemsOf(body: unknown): any[] {
  if (Array.isArray(body)) return body;
  const items = (body as { items?: unknown })?.items;
  return Array.isArray(items) ? items : [];
}

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel(/Email/).fill(email);
  await page.getByLabel(/Password/).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
}

async function logout(page: Page) {
  await page.getByRole("button", { name: /Log out/ }).click();
  await expect(page).toHaveURL(/\/login/);
}

test("V3 training journey: feedback, skills, theory test, readiness, privacy", async ({ page, request }) => {
  test.setTimeout(300_000);
  const ownerToken = await apiToken(request);
  const run = uniqueRun();
  const instructorEmail = `e2e-instructor-${run.suffix}@firstgear.local`;
  const learnerEmail = `e2e-learner-${run.suffix}@firstgear.local`;
  const password = "E2ePass123!";

  // --- Setup via API -----------------------------------------------------
  const instructorUser = await apiJson(request, ownerToken, "POST", "/users", {
    email: instructorEmail, password, full_name: "E2E Instructor", role: "instructor",
  });
  expect(instructorUser.status, JSON.stringify(instructorUser.body)).toBe(201);

  const instructor = await apiJson(request, ownerToken, "POST", "/instructors", {
    full_name: `E2E Instructor ${run.suffix.slice(-6)}`,
    user_id: instructorUser.body.id,
    vehicle_types: ["car"],
    availability: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      weekday, start_time: "06:00", end_time: "20:00", is_available: true,
    })),
  });
  expect(instructor.status, JSON.stringify(instructor.body)).toBe(201);

  const courses = await apiJson(request, ownerToken, "GET", "/courses");
  const carCourse = itemsOf(courses.body).find((c: any) => c.slug === "car-learner");
  expect(carCourse).toBeTruthy();

  async function makeEnrolledLearner(name: string, phone: string) {
    const learner = await apiJson(request, ownerToken, "POST", "/learners", {
      full_name: name, phone_number: phone, preferred_vehicle_type: "car",
      date_of_birth: "2000-01-01", status: "active",
    });
    expect(learner.status, JSON.stringify(learner.body)).toBe(201);
    const enrollment = await apiJson(request, ownerToken, "POST", "/enrollments", {
      learner_id: learner.body.id, course_id: carCourse.id, status: "confirmed",
    });
    expect(enrollment.status, JSON.stringify(enrollment.body)).toBe(201);
    return { learner: learner.body, enrollment: enrollment.body };
  }

  const primary = await makeEnrolledLearner(run.name, run.phone);
  const other = await makeEnrolledLearner(`${run.name} Other`, `96${run.suffix.slice(-8)}`);

  const learnerUser = await apiJson(request, ownerToken, "POST", "/users", {
    email: learnerEmail, password, full_name: run.name, role: "learner",
    learner_id: primary.learner.id,
  });
  expect(learnerUser.status, JSON.stringify(learnerUser.body)).toBe(201);

  const vehicles = await apiJson(request, ownerToken, "GET", "/vehicles?page=1&page_size=50");
  const car = itemsOf(vehicles.body).find(
    (v: any) => v.vehicle_type === "car" && v.availability_status === "available");
  expect(car).toBeTruthy();

  // Booking two days ahead at a run-unique time, then marked completed (V2).
  const lessonDate = new Date(Date.now() + 2 * 24 * 3600 * 1000);
  const dateStr = lessonDate.toISOString().slice(0, 10);
  const minute = String(Number(run.suffix.slice(-2)) % 60).padStart(2, "0");
  const booking = await apiJson(request, ownerToken, "POST", "/bookings", {
    learner_id: primary.learner.id, enrollment_id: primary.enrollment.id,
    instructor_id: instructor.body.id, vehicle_id: car.id,
    start_datetime: `${dateStr}T10:${minute}:00+05:30`,
  });
  expect(booking.status, JSON.stringify(booking.body)).toBe(201);
  const completed = await apiJson(request, ownerToken, "POST",
    `/bookings/${booking.body.id}/complete`, {});
  expect(completed.status, JSON.stringify(completed.body)).toBe(200);
  // --- 1–6. Instructor logs in, opens pending feedback, submits report ---
  await login(page, instructorEmail, password);
  await page.goto("/training");
  await expect(page.getByRole("heading", { name: "Pending feedback" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(run.name).first()).toBeVisible();

  await page.goto(`/training/lessons/${booking.body.id}`);
  await page.getByRole("button", { name: /Submit feedback/ }).click();
  await expect(page).toHaveURL(new RegExp(`/training/lessons/${booking.body.id}/feedback`));
  await page.getByLabel(/lesson objective/i).fill("Junction handling and mirror checks");
  await page.getByLabel(/lesson outcome/i).selectOption("good");
  await page.getByLabel(/^recommendation/i).selectOption("continue_planned");
  await page.getByLabel(/^strengths/i).fill("Calm and observant at junctions");
  await page.getByLabel(/areas to improve/i).fill("Earlier mirror checks before turning");
  await page.getByLabel(/instructor comments/i).fill("Steady progress, keep practising");
  await page.getByRole("button", { name: /submit report/i }).click();
  await expect(page.getByText(/Calm and observant at junctions/)).toBeVisible({ timeout: 20_000 });
  // --- 7–9. Assess skills + add recommendation from the lesson page ------
  await page.goto(`/training/lessons/${booking.body.id}`);
  await page.getByRole("button", { name: "Assess skills" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Assess skills" });
  await dialog.getByRole("button", { name: "Brake control rating 4" }).click();
  await dialog.getByRole("button", { name: "Mirror usage rating 3" }).click();
  await dialog.getByRole("button", { name: /save assessments/i }).click();
  await expect(page.getByText(/Brake control/).first()).toBeVisible({ timeout: 20_000 });

  await page.getByRole("button", { name: "Add recommendation" }).first().click();
  await page.getByLabel(/New recommendation/).fill("Practise mirror checks before every turn");
  await page.getByRole("button", { name: "Add recommendation" }).last().click();
  await expect(page.getByText(/Practise mirror checks before every turn/))
    .toBeVisible({ timeout: 20_000 });
  // --- 10–12. Learner progress reflects feedback/skills/recommendation ---
  await page.goto(`/training/learners/${primary.learner.id}`);
  await expect(page.getByText("Lessons", { exact: true }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/not combined into one score/)).toBeVisible();
  await page.getByRole("tab", { name: "Skill Assessment" }).click();
  await expect(page.getByText("Brake control").first()).toBeVisible();
  await page.getByRole("tab", { name: "Instructor Feedback" }).click();
  await expect(page.getByText(/Calm and observant at junctions/)).toBeVisible();
  // --- 13–20. Learner views own progress, takes theory practice test -----
  await logout(page);
  await login(page, learnerEmail, password);
  await page.goto(`/training/learners/${primary.learner.id}`);
  await expect(page.getByText("Lessons", { exact: true }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Practise mirror checks before every turn/)).toBeVisible();

  await page.goto("/practice-tests");
  await expect(page.getByText("Traffic Signs & Rules Practice")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/not an official RTO/i).first()).toBeVisible();
  await page.getByRole("button", { name: "View test" }).first().click();
  await page.getByRole("button", { name: /Start practice test/ }).click();
  await expect(page.getByText(/Question 1 of/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("timer")).toBeVisible();

  // Answer every question (first option), navigating with Next.
  const counter = await page.getByText(/Question 1 of \d+/).textContent();
  const totalQuestions = Number(counter?.match(/of (\d+)/)?.[1] ?? 0);
  expect(totalQuestions).toBeGreaterThan(0);
  for (let i = 0; i < totalQuestions; i++) {
    await page.locator('input[type="radio"]').first().check();
    if (i < totalQuestions - 1) {
      await page.getByRole("button", { name: /Next/ }).click();
    }
  }
  await page.getByRole("button", { name: /submit practice test/i }).click();
  await page.getByRole("button", { name: /submit answers/i }).click();
  await expect(page.getByText(/Correct/).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/%|Passed|Failed/).first()).toBeVisible();

  // Result persisted in history (API + learner Theory tab).
  const learnerLogin = await apiJson(request, "", "POST", "/auth/login", {
    email: learnerEmail, password,
  });
  const learnerToken = learnerLogin.body.access_token as string;
  const history = await apiJson(request, learnerToken, "GET",
    `/learners/${primary.learner.id}/practice-test-history`);
  expect(history.status).toBe(200);
  expect(history.body.summary.attempts).toBeGreaterThanOrEqual(1);
  // --- 21–25. Instructor submits readiness assessment --------------------
  await logout(page);
  await login(page, instructorEmail, password);
  await page.goto(`/training/learners/${primary.learner.id}`);
  await page.getByRole("tab", { name: "Readiness" }).click();
  await expect(page.getByText(/internal school assessment/i)).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: /Record readiness assessment/ }).click();
  await page.getByLabel(/readiness status/i).selectOption("almost_ready");
  await page.getByLabel(/safety observations/i)
    .fill("Consistent mirror checks and safe speed; needs more junction practice");
  await page.getByRole("button", { name: /save readiness assessment/i }).click();
  await expect(page.getByText("Almost Ready").first()).toBeVisible({ timeout: 20_000 });
  // --- 26–27. Cross-learner access rejected ------------------------------
  const crossProgress = await apiJson(request, learnerToken, "GET",
    `/training/learners/${other.learner.id}/progress`);
  expect(crossProgress.status).toBe(403);
  const crossHistory = await apiJson(request, learnerToken, "GET",
    `/training/learners/${other.learner.id}/lesson-history`);
  expect(crossHistory.status).toBe(403);
  const crossTheory = await apiJson(request, learnerToken, "GET",
    `/learners/${other.learner.id}/practice-test-history`);
  expect(crossTheory.status).toBe(403);
});
