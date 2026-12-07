import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright config for the e2e user-journey tests (see `e2e-tests/`).
 *
 * Tests run against the real Next.js app (dev server on :3010) backed by the
 * local subscription-management mock server (on :3011), so the signed-out
 * journeys need no external backend and no real Clerk account.
 *
 * Both servers are started automatically via `webServer`. If you already have
 * them running locally (`pnpm mock` / `pnpm dev`), they are reused instead.
 */
export default defineConfig({
  testDir: './e2e-tests/tests',
  outputDir: './e2e-tests/test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:3010',
    // The dev server compiles pages on first hit, so allow generous timeouts.
    navigationTimeout: 60_000,
    actionTimeout: 20_000,
    trace: 'on-first-retry',
  },
  // The same journeys run on desktop and mobile devices. VRT baselines are
  // stored per project (e.g. home-signed-out-chromium-darwin.png, …webkit…, …mobile-safari…).
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: [
    {
      command: 'pnpm mock',
      url: 'http://localhost:3011/plans',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: 'pnpm dev',
      url: 'http://localhost:3010',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
})
