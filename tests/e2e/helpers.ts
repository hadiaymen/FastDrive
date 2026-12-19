import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const API_URL = process.env.E2E_API_URL ?? "http://localhost:8000/api/v1";
export const OWNER_EMAIL = process.env.E2E_OWNER_EMAIL ?? "owner@firstgear.local";
export const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD ?? "ChangeMe123!";

/** Unique suffix per run so re-runs never hit duplicate-phone 409s. */
export function uniqueRun(): { suffix: string; phone: string; name: string } {
  const suffix = String(Date.now());
  const phone = `98${suffix.slice(-8)}`;
  return { suffix, phone, name: `E2E Learner ${suffix.slice(-6)}` };
}

export async function loginAsOwner(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(/Email/).fill(OWNER_EMAIL);
  await page.getByLabel(/Password/).fill(OWNER_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
}

/** API token for direct backend assertions (step 13 of spec §17). */
export async function apiToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${API_URL}/auth/login`, {
    data: { email: OWNER_EMAIL, password: OWNER_PASSWORD },
  });
  expect(res.ok(), `API login failed: ${res.status()}`).toBeTruthy();
  return (await res.json()).access_token as string;
}

/** Select the <option> whose visible text contains `text` in a <select>. */
export async function selectOptionContaining(
  page: Page,
  selector: string,
  text: string,
): Promise<void> {
  const option = page.locator(`${selector} option`, { hasText: text }).first();
  await expect(option).toHaveCount(1);
  const value = await option.getAttribute("value");
  expect(value).toBeTruthy();
  await page.locator(selector).selectOption(value!);
}

// 1x1 transparent PNG (valid magic bytes, passes backend document validation).
export const PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

// Minimal valid PDF (header + EOF; backend checks magic bytes / MIME / size).
export const PDF_BUFFER = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
  "utf-8",
);
