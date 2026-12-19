import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers";

/** Mobile smoke (390×844): no horizontal overflow, sidebar collapses. */
test("mobile viewport: dashboard + learners, sidebar collapsed, no overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAsOwner(page);

  for (const path of ["/dashboard", "/learners"]) {
    await page.goto(path);
    await expect(page.getByLabel("Open navigation")).toBeVisible();
    // Sidebar is off-canvas until the hamburger is tapped.
    const sidebar = page.getByLabel("Main navigation");
    const box = await sidebar.boundingBox();
    expect(box, "sidebar should have a bounding box").toBeTruthy();
    expect(box!.x + box!.width).toBeLessThanOrEqual(1);
    // No horizontal page overflow.
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
  }

  // Hamburger opens the sidebar; a nav link then works.
  await page.getByLabel("Open navigation").click();
  const sidebar = page.getByLabel("Main navigation");
  await expect
    .poll(async () => (await sidebar.boundingBox())?.x ?? -999)
    .toBeGreaterThanOrEqual(0);
  await sidebar.getByRole("link", { name: "Enquiries" }).click();
  await expect(page).toHaveURL(/\/enquiries/);
  await page.screenshot({ path: "screenshots/mobile-enquiries.png" });
});
