import { expect, test } from "@playwright/test";
import {
  API_URL,
  PDF_BUFFER,
  PNG_BUFFER,
  apiToken,
  loginAsOwner,
  selectOptionContaining,
  uniqueRun,
} from "./helpers";

/**
 * Spec §17 full journey, steps 1–13, against the real frontend + backend + DB.
 * Data is unique per run (timestamp-derived phone) so the spec is re-runnable
 * against the same database.
 */
test("§17 journey: login → enquiry → trial → learner → documents → enrollment → signed form", async ({
  page,
  request,
}) => {
  const { phone, name } = uniqueRun();
  let enquiryId = "";
  let learnerId = "";
  let enrollmentId = "";

  await test.step("1. Staff logs in", async () => {
    await loginAsOwner(page);
    await expect(page.getByText("Total enquiries")).toBeVisible();
    await page.screenshot({ path: "screenshots/dashboard.png" });
  });

  await test.step("2. Creates a new enquiry", async () => {
    await page.goto("/enquiries");
    await page.getByRole("button", { name: "Add enquiry" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Add enquiry" });
    await dialog.locator("#full_name").fill(name);
    await dialog.locator("#phone_number").fill(phone);
    await dialog.locator("#source").selectOption("whatsapp");
    await selectOptionContaining(page, "#interested_course_id", "Car Learner");
    await dialog.locator("#preferred_vehicle_type").selectOption("car");
    await dialog.locator("#email").fill("e2e.learner@example.com");
    await dialog.locator("#date_of_birth").fill("2000-01-15");
    await dialog.locator("#address").fill("12 MG Road, Kochi");
    await dialog.locator("#pickup_location").fill("Kaloor");
    await dialog.getByRole("button", { name: "Add enquiry" }).click();
    await expect(dialog).toBeHidden();
    const rowLink = page.getByRole("link", { name: new RegExp(name) });
    await expect(rowLink).toBeVisible();
    await rowLink.click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    enquiryId = page.url().split("/enquiries/")[1];
    expect(enquiryId).toBeTruthy();
    await expect(page.getByText("New", { exact: true }).first()).toBeVisible();
  });

  await test.step("3. Updates enquiry status", async () => {
    await page.getByLabel("Update enquiry status").selectOption("contacted");
    await expect(page.getByText("Contacted", { exact: true }).first()).toBeVisible();
  });

  await test.step("4. Schedules a trial request", async () => {
    await page.getByRole("button", { name: "Request trial" }).click();
    const dialog = page.getByRole("dialog", { name: "Request trial lesson" });
    await expect(dialog.locator("#prospect_name")).toHaveValue(name);
    await dialog.locator("#status").selectOption("scheduled");
    const date = new Date(Date.now() + 2 * 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 10);
    await dialog.locator("#preferred_date").fill(date);
    await dialog.locator("#preferred_time").fill("10:30");
    await dialog.locator("#pickup_location").fill("Kaloor");
    await dialog.getByRole("button", { name: "Request trial" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/TRL-\d+/).first()).toBeVisible();
    await expect(
      page.getByText("Trial Scheduled", { exact: true }).first(),
    ).toBeVisible();
  });

  await test.step("5. Marks the trial completed", async () => {
    await page.goto("/trials");
    await page.getByPlaceholder(/Search by prospect name/).fill(name);
    const row = page.locator("tr", { hasText: name });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: /Completed/ }).click();
    await expect(row.getByText("Completed", { exact: true })).toBeVisible();
    // Enquiry status follows the completed trial.
    await page.goto(`/enquiries/${enquiryId}`);
    await expect(
      page.getByText("Trial Completed", { exact: true }).first(),
    ).toBeVisible();
  });

  await test.step("6. Converts the enquiry into a learner", async () => {
    await page.getByRole("button", { name: "Convert to learner" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Convert to learner" });
    await dialog.locator("#emergency_contact_name").fill("E2E Parent");
    await dialog.locator("#emergency_contact_phone").fill("9876501234");
    await dialog.getByRole("button", { name: "Convert to learner" }).click();
    await expect(page).toHaveURL(/\/learners\/[0-9a-f-]{36}/);
    learnerId = page.url().split("/learners/")[1];
    expect(learnerId).toBeTruthy();
  });

  await test.step("7. Opens the learner profile (data reused from enquiry)", async () => {
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await expect(page.getByText(/LRN-\d+/).first()).toBeVisible();
    await expect(page.getByText("Personal Information")).toBeVisible();
    await expect(page.getByText("12 MG Road, Kochi")).toBeVisible();
    await expect(page.getByText("Trial History")).toBeVisible();
    await page.screenshot({ path: "screenshots/learner-profile.png" });
  });

  await test.step("8. Uploads ID proof and address proof", async () => {
    await page.locator("#document_type").selectOption("government_id");
    await page.locator("#document_file").setInputFiles({
      name: "id-proof.png",
      mimeType: "image/png",
      buffer: PNG_BUFFER,
    });
    await page.getByRole("button", { name: "Upload document" }).click();
    await expect(page.getByText(/id-proof\.png/)).toBeVisible();
    await expect(page.locator("tr", { hasText: "id-proof.png" })).toContainText("Government ID");

    await page.locator("#document_type").selectOption("address_proof");
    await page.locator("#document_file").setInputFiles({
      name: "address-proof.pdf",
      mimeType: "application/pdf",
      buffer: PDF_BUFFER,
    });
    await page.getByRole("button", { name: "Upload document" }).click();
    await expect(page.getByText(/address-proof\.pdf/)).toBeVisible();
    await expect(page.locator("tr", { hasText: "address-proof.pdf" })).toContainText("Address Proof");
  });

  await test.step("9–10. Selects a course and creates an enrollment", async () => {
    await page.getByRole("button", { name: "Enroll in course" }).click();
    const dialog = page.getByRole("dialog", { name: new RegExp(`Enroll ${name}`) });
    await selectOptionContaining(page, "#course_id", "Car Learner");
    // Fee breakdown comes from the DB course price (₹7,500), not hardcoded UI.
    await expect(dialog.getByLabel("Fee breakdown")).toContainText("₹7,500");
    await dialog.getByRole("button", { name: "Create enrollment" }).click();
    await expect(dialog).toBeHidden();
    const enrollmentLink = page.getByRole("link", { name: /ENR-\d+/ });
    await expect(enrollmentLink).toBeVisible();
    await enrollmentLink.click();
    await expect(page).toHaveURL(/\/enrollments\/[0-9a-f-]{36}/);
    enrollmentId = page.url().split("/enrollments/")[1];
    await expect(page.getByText("Car Learner").first()).toBeVisible();
    await expect(page.getByText("₹7,500").first()).toBeVisible();
  });

  await test.step("11. Generates the enrollment form (snapshot rendered)", async () => {
    await page
      .getByRole("button", { name: "Generate enrollment form" })
      .click();
    await expect(page.getByText("Learner information")).toBeVisible();
    await expect(page.getByText(name).first()).toBeVisible();
    await expect(page.getByText("Agreed fee")).toBeVisible();
    await expect(page.getByText("₹7,500").first()).toBeVisible();
    await expect(
      page.getByText(/Terms and conditions/),
    ).toBeVisible();
    await expect(page.getByText(/Enrollment Terms \(version 1\.0\)/)).toBeVisible();
    await page.screenshot({ path: "screenshots/enrollment-form.png" });
  });

  await test.step("12. Completes the digital signature (canvas + consent)", async () => {
    const canvas = page.getByLabel("Signature drawing area");
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();
    const { x, y, width, height } = box!;
    await page.mouse.move(x + width * 0.15, y + height * 0.7);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.35, y + height * 0.3, { steps: 8 });
    await page.mouse.move(x + width * 0.55, y + height * 0.75, { steps: 8 });
    await page.mouse.move(x + width * 0.8, y + height * 0.4, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByText("Signature captured")).toBeVisible();
    await page.locator("#signer_name").fill(name);
    await page.locator("#consent").check();
    await page.screenshot({ path: "screenshots/signature.png" });
    await page.getByRole("button", { name: "Sign enrollment form" }).click();
    await expect(page.getByText("Form signed", { exact: true })).toBeVisible();
    await expect(page.getByText(new RegExp(`Signed by ${name}`))).toBeVisible();
    await expect(page.getByText(/signature image captured/)).toBeVisible();
    await expect(page.getByText("Yes", { exact: true }).first()).toBeVisible();
  });

  await test.step("13. Learner + enrollment + signed state correct in DB (via API)", async () => {
    const token = await apiToken(request);
    const headers = { Authorization: `Bearer ${token}` };

    const learnerRes = await request.get(`${API_URL}/learners/${learnerId}`, {
      headers,
    });
    expect(learnerRes.ok()).toBeTruthy();
    const learner = await learnerRes.json();
    expect(learner.full_name).toBe(name);
    expect(learner.phone_number).toBe(`+91${phone}`);
    expect(learner.enquiry_id).toBe(enquiryId);
    expect(learner.documents).toHaveLength(2);
    expect(
      learner.documents.map((d: { document_type: string }) => d.document_type).sort(),
    ).toEqual(["address_proof", "government_id"]);
    expect(learner.enrollments).toHaveLength(1);
    expect(learner.trials).toHaveLength(1);
    expect(learner.trials[0].status).toBe("completed");

    const enquiryRes = await request.get(`${API_URL}/enquiries/${enquiryId}`, {
      headers,
    });
    const enquiry = await enquiryRes.json();
    expect(enquiry.status).toBe("converted");
    expect(enquiry.converted_learner.id).toBe(learnerId);

    const enrollmentRes = await request.get(
      `${API_URL}/enrollments/${enrollmentId}`,
      { headers },
    );
    const enrollment = await enrollmentRes.json();
    expect(enrollment.course_price_paise).toBe(750000);
    expect(enrollment.final_fee_paise).toBe(750000);
    expect(enrollment.terms_accepted).toBe(true);
    // Documents uploaded but not verified -> pending_documents (contract rule).
    expect(enrollment.status).toBe("pending_documents");
    expect(enrollment.signature.signer_name).toBe(name);
    expect(enrollment.signature.has_signature_image).toBe(true);

    const formRes = await request.get(
      `${API_URL}/enrollments/${enrollmentId}/form`,
      { headers },
    );
    const form = await formRes.json();
    expect(form.terms_version).toBe("1.0");
    expect(form.snapshot.learner.full_name).toBe(name);
    expect(form.snapshot.course.name).toBe("Car Learner");
    expect(form.snapshot.enrollment.final_fee_paise).toBe(750000);
    expect(form.snapshot.terms_text).toContain("Enrollment Terms");
    expect(form.signature.consent).toBe(true);
  });
});
