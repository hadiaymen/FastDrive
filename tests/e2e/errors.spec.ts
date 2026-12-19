import { expect, test } from "@playwright/test";
import {
  API_URL,
  OWNER_EMAIL,
  apiToken,
  loginAsOwner,
  selectOptionContaining,
  uniqueRun,
} from "./helpers";

/** Error cases from spec §17 ("Test error cases as well as successful operations"). */

test("wrong-password login shows an error and stays on /login", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel(/Email/).fill(OWNER_EMAIL);
  await page.getByLabel(/Password/).fill("definitely-the-wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password." })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("duplicate enquiry shows 409 handling (link to existing + create anyway)", async ({
  page,
  request,
}) => {
  const { phone, name } = uniqueRun();
  const token = await apiToken(request);
  const headers = { Authorization: `Bearer ${token}` };
  const courses = await (
    await request.get(`${API_URL}/courses`, { headers })
  ).json();
  const carLearner = courses.find((c: { slug: string }) => c.slug === "car-learner");
  const created = await request.post(`${API_URL}/enquiries`, {
    headers,
    data: {
      full_name: name,
      phone_number: phone,
      source: "phone",
      interested_course_id: carLearner.id,
      preferred_vehicle_type: "car",
    },
  });
  expect(created.status()).toBe(201);
  const existing = await created.json();

  // Same phone again through the UI -> backend 409 -> DuplicateAlert.
  await loginAsOwner(page);
  await page.goto("/enquiries");
  await page.getByRole("button", { name: "Add enquiry" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add enquiry" });
  await dialog.locator("#full_name").fill(`${name} Again`);
  await dialog.locator("#phone_number").fill(phone);
  await selectOptionContaining(page, "#interested_course_id", "Car Learner");
  await dialog.getByRole("button", { name: "Add enquiry" }).click();

  const alert = dialog.getByRole("alert");
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("link", { name: "View existing enquiry" })).toHaveAttribute(
    "href",
    `/enquiries/${existing.id}`,
  );
  await expect(alert.getByRole("button", { name: "Create anyway" })).toBeVisible();
});

test("invalid document type is rejected (UI validation and API)", async ({
  page,
  request,
}) => {
  const { phone, name } = uniqueRun();
  const token = await apiToken(request);
  const headers = { Authorization: `Bearer ${token}` };
  const created = await request.post(`${API_URL}/learners`, {
    headers,
    data: {
      full_name: name,
      phone_number: phone,
      preferred_vehicle_type: "car",
    },
  });
  expect(created.status()).toBe(201);
  const learner = await created.json();

  // API rejects a .txt upload outright.
  const apiUpload = await request.post(
    `${API_URL}/learners/${learner.id}/documents`,
    {
      headers,
      multipart: {
        document_type: "government_id",
        file: {
          name: "notes.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("not a document"),
        },
      },
    },
  );
  expect(apiUpload.status()).toBeGreaterThanOrEqual(400);
  expect(apiUpload.status()).toBeLessThan(500);

  // UI shows the validation error and uploads nothing.
  await loginAsOwner(page);
  await page.goto(`/learners/${learner.id}`);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.locator("#document_file").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not a document"),
  });
  await page.getByRole("button", { name: "Upload document" }).click();
await expect(page.getByRole("alert").filter({ hasText: "Only PDF" })).toBeVisible();
  await expect(page.getByText("No documents uploaded")).toBeVisible();
});
