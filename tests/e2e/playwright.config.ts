import { defineConfig } from "@playwright/test";

/**
 * FastDrive V1 E2E config.
 *
 * Prerequisites (see root README): backend on http://localhost:8000 (migrated
 * + seeded) and frontend on http://localhost:3000 built with
 * NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1.
 * Override with E2E_BASE_URL / E2E_API_URL / E2E_OWNER_EMAIL / E2E_OWNER_PASSWORD.
 * Single worker + headless keeps memory use low.
 */
export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    headless: true,
    viewport: { width: 1280, height: 900 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    launchOptions: {
      // --no-sandbox is required when running as root (e.g. in a container/VM).
      args: ["--no-sandbox"],
      ...(process.env.PW_CHROMIUM_PATH
        ? { executablePath: process.env.PW_CHROMIUM_PATH }
        : {}),
    },
  },
});
