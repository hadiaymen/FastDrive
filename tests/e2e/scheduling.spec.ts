import { expect, test, type APIRequestContext } from "@playwright/test";
import { API_URL, apiToken, uniqueRun } from "./helpers";

/** Next Mon–Sat date at least `minDaysAhead` away, as yyyy-mm-dd. */
function futureSchoolDate(minDaysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + minDaysAhead);
  while (d.getDay() === 0) d.setDate(d.getDate() + 1); // no Sunday lessons
  return d.toISOString().slice(0, 10);
}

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

test("V2 scheduling journey: book, reschedule, cancel, double-booking rejected", async ({ page, request }) => {
  const ownerToken = await apiToken(request);
  const run = uniqueRun();
  const staffEmail = `e2e-staff-${run.suffix}@firstgear.local`;
  const staffPassword = "StaffPass123!";

  // Setup via API: office-staff user + two enrolled learners (V1 records).
  const staff = await apiJson(request, ownerToken, "POST", "/users", {
    email: staffEmail, password: staffPassword,
    full_name: "E2E Office Staff", role: "office_staff",
  });
  expect(staff.status, JSON.stringify(staff.body)).toBe(201);

  const courses = await apiJson(request, ownerToken, "GET", "/courses");
  const carCourse = itemsOf(courses.body).find((c: { slug: string }) => c.slug === "car-learner");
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
  const secondPhone = `97${run.suffix.slice(-8)}`;
  const secondary = await makeEnrolledLearner(`${run.name} Two`, secondPhone);

  const lessonDate = futureSchoolDate(2);
  const rescheduleDate = futureSchoolDate(4);
  const cancelDate = futureSchoolDate(6);

  // Pick an instructor/vehicle actually free at the lesson slot so the spec
  // is re-runnable against the same database.
  async function availabilityAt(date: string, time: string, learnerId: string, enrollmentId: string) {
    const res = await apiJson(request, ownerToken, "GET",
      `/availability?start_datetime=${encodeURIComponent(`${date}T${time}:00+05:30`)}` +
      `&learner_id=${learnerId}&enrollment_id=${enrollmentId}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body;
  }
  async function findFreeSlot(
    date: string, learnerId: string, enrollmentId: string,
    instructorId?: string, vehicleId?: string,
  ): Promise<string> {
    for (const time of ["08:00", "09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00"]) {
      const avail = await availabilityAt(date, time, learnerId, enrollmentId);
      const insOk = instructorId
        ? avail.instructors.some((i: any) => i.instructor.id === instructorId && i.available)
        : avail.instructors.some((i: any) => i.available && i.instructor.vehicle_types.includes("car"));
      const vehOk = vehicleId
        ? avail.vehicles.some((v: any) => v.vehicle.id === vehicleId && v.available)
        : avail.vehicles.some((v: any) => v.available && v.vehicle.vehicle_type === "car");
      if (insOk && vehOk) return time;
    }
    throw new Error(`No free slot on ${date}`);
  }

  const lessonTime = await findFreeSlot(lessonDate, primary.learner.id, primary.enrollment.id);
  const lessonAvail = await availabilityAt(lessonDate, lessonTime, primary.learner.id, primary.enrollment.id);
  const carInstructor = lessonAvail.instructors.find(
    (i: any) => i.available && i.instructor.vehicle_types.includes("car")).instructor;
  const carVehicle = lessonAvail.vehicles.find(
    (v: any) => v.available && v.vehicle.vehicle_type === "car").vehicle;
  const rescheduleTime = await findFreeSlot(
    rescheduleDate, primary.learner.id, primary.enrollment.id, carInstructor.id, carVehicle.id);
  const cancelTime = await findFreeSlot(
    cancelDate, secondary.learner.id, secondary.enrollment.id, carInstructor.id, carVehicle.id);

  // 1–2. Log in as office staff, open the scheduling dashboard.
  await page.goto("/login");
  await page.getByLabel(/Email/).fill(staffEmail);
  await page.getByLabel(/Password/).fill(staffPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.getByRole("link", { name: /Scheduling/ }).first().click();
  await expect(page.getByRole("heading", { name: "Scheduling" })).toBeVisible();
  await expect(page.getByText("Available instructors")).toBeVisible();
  await expect(page.getByText("Available vehicles")).toBeVisible();

  // 3–9. Create a booking for the enrolled learner.
  await page.getByRole("button", { name: /Create booking/ }).first().click();
  await page.getByPlaceholder("Search learners…").fill(run.name);
  const learnerSelect = page.getByLabel(/^Learner/);
  await expect(learnerSelect.locator("option", { hasText: run.name }).first()).toHaveCount(1);
  await learnerSelect.selectOption(primary.learner.id);
  await expect(page.getByRole("dialog", { name: "Create booking" }).getByText("Car Learner", { exact: true })).toBeVisible();
  await expect(page.getByText(/45 min lesson/)).toBeVisible();
  await page.getByLabel(/Date and time/).fill(`${lessonDate}T${lessonTime}`);
  const instructorRadio = page.getByLabel(`Instructor ${carInstructor.full_name}`);
  await expect(instructorRadio).toBeEnabled({ timeout: 20_000 });
  await instructorRadio.check();
  const vehicleRadio = page.getByLabel(`Vehicle ${carVehicle.registration_number}`);
  await expect(vehicleRadio).toBeEnabled();
  await vehicleRadio.check();
  await page.getByLabel(/Pickup location/).fill("E2E pickup point");
  await page.getByRole("button", { name: "Create booking" }).last().click();
  await expect(page.getByText(/Booking BKG-\d+ created/)).toBeVisible({ timeout: 20_000 });

  // Booking persisted; balance reserves one upcoming lesson, none used.
  const bookings = await apiJson(request, ownerToken, "GET",
    `/bookings?learner_id=${primary.learner.id}&page=1&page_size=50`);
  expect(itemsOf(bookings.body)).toHaveLength(1);
  const booking = itemsOf(bookings.body)[0];
  expect(booking.lesson_duration_minutes).toBe(45);
  const balance1 = await apiJson(request, ownerToken, "GET",
    `/learners/${primary.learner.id}/lesson-balance`);
  expect(balance1.body.total_lessons).toBe(20);
  expect(balance1.body.upcoming_lessons).toBe(1);
  expect(balance1.body.used_lessons).toBe(0);
  expect(balance1.body.remaining_lessons).toBe(19);

  // 10. Booking appears in the calendar (month view, navigate if needed).
  async function showMonthOf(dateStr: string) {
    await page.getByRole("button", { name: "Month" }).click();
    const now = new Date();
    const [y, m] = dateStr.split("-").map(Number);
    const diff = (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth());
    for (let i = 0; i < diff; i += 1) {
      await page.locator(".fc-next-button").click();
      await page.waitForTimeout(800);
    }
  }
  await showMonthOf(lessonDate);
  const event = page.locator(".fc-event", { hasText: run.name }).first();
  await expect(event).toBeVisible({ timeout: 20_000 });

  // 11–12. Learner profile shows the lesson in the Scheduling section.
  await page.goto(`/learners/${primary.learner.id}`);
  await expect(page.getByRole("heading", { name: "Scheduling" })).toBeVisible();
  await expect(page.getByText(booking.booking_code).first()).toBeVisible();

  // 13–15. Reschedule via the booking detail; old slot released, new occupied.
  await page.goto("/scheduling");
  await page.getByPlaceholder("Search learner…").fill(run.name);
  await showMonthOf(lessonDate);
  const eventAgain = page.locator(".fc-event", { hasText: run.name }).first();
  await expect(eventAgain).toBeVisible({ timeout: 20_000 });
  await eventAgain.click();
  await expect(page.getByText(booking.booking_code).first()).toBeVisible();
  await page.getByRole("button", { name: /^Reschedule$/ }).click();
  await page.getByLabel(/New date and time/).fill(`${rescheduleDate}T${rescheduleTime}`);
  await page.getByLabel(/^Reason/).fill("E2E reschedule");
  await page.getByRole("button", { name: "Reschedule booking" }).click();
  await expect(page.getByText("Booking rescheduled.")).toBeVisible({ timeout: 20_000 });

  const afterReschedule = await apiJson(request, ownerToken, "GET", `/bookings/${booking.id}`);
  expect(afterReschedule.body.status).toBe("rescheduled");
  expect(afterReschedule.body.reschedule_count).toBe(1);
  expect(afterReschedule.body.start_datetime).toContain(rescheduleDate);
  const history = await apiJson(request, ownerToken, "GET", `/bookings/${booking.id}/history`);
  expect(itemsOf(history.body).length).toBeGreaterThanOrEqual(2);

  // Old slot is free again: availability at the original time shows the
  // instructor available.
  const oldSlot = await apiJson(request, ownerToken, "GET",
    `/availability?start_datetime=${encodeURIComponent(`${lessonDate}T${lessonTime}:00+05:30`)}` +
    `&learner_id=${secondary.learner.id}&enrollment_id=${secondary.enrollment.id}`);
  const oldInstructor = oldSlot.body.instructors.find(
    (i: { instructor: { id: string } }) => i.instructor.id === carInstructor.id);
  expect(oldInstructor.available).toBe(true);

  // 16–17. Create + cancel another booking; cancellation history recorded.
  const secondBooking = await apiJson(request, ownerToken, "POST", "/bookings", {
    learner_id: secondary.learner.id, enrollment_id: secondary.enrollment.id,
    instructor_id: carInstructor.id, vehicle_id: carVehicle.id,
    start_datetime: `${cancelDate}T${cancelTime}:00+05:30`, status: "confirmed",
  });
  expect(secondBooking.status, JSON.stringify(secondBooking.body)).toBe(201);
  const cancelled = await apiJson(request, ownerToken, "POST",
    `/bookings/${secondBooking.body.id}/cancel`, { reason: "E2E cancellation" });
  expect(cancelled.status).toBe(200);
  expect(cancelled.body.status).toBe("cancelled");
  expect(cancelled.body.cancellation_counts_as_used).toBe(false); // >3h ahead
  const cancelHistory = await apiJson(request, ownerToken, "GET",
    `/bookings/${secondBooking.body.id}/history`);
  expect(itemsOf(cancelHistory.body).some(
    (h: { action: string }) => h.action.includes("cancel"))).toBe(true);

  // 18. Lesson balance/usage still consistent after reschedule + cancel.
  const balance2 = await apiJson(request, ownerToken, "GET",
    `/learners/${primary.learner.id}/lesson-balance`);
  expect(balance2.body.upcoming_lessons).toBe(1);
  expect(balance2.body.used_lessons).toBe(0);
  expect(balance2.body.remaining_lessons).toBe(19);
  const balanceSecondary = await apiJson(request, ownerToken, "GET",
    `/learners/${secondary.learner.id}/lesson-balance`);
  expect(balanceSecondary.body.cancelled_lessons).toBe(1);
  expect(balanceSecondary.body.remaining_lessons).toBe(20);

  // 19–20. Double booking the same instructor/vehicle slot is rejected.
  const clash = await apiJson(request, ownerToken, "POST", "/bookings", {
    learner_id: secondary.learner.id, enrollment_id: secondary.enrollment.id,
    instructor_id: carInstructor.id, vehicle_id: carVehicle.id,
    start_datetime: `${rescheduleDate}T${rescheduleTime}:00+05:30`, status: "confirmed",
  });
  expect(clash.status).toBe(409);
  expect(String(clash.body.detail)).toMatch(/instructor|vehicle|learner/i);

  // Notification records exist for the booking lifecycle.
  const notifications = await apiJson(request, ownerToken, "GET",
    "/notifications?page=1&page_size=50");
  expect(itemsOf(notifications.body).length).toBeGreaterThan(0);
});
