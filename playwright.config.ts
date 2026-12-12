import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright config for the e2e user-journey tests (see `e2e-tests/`).
 *
 * The same journeys run against two interchangeable backends:
 *
 *  1. Mock mode (default, `pnpm e2e`) — the local subscription-management
 *     mock server (mock-server/, on :3011). No external backend or real Clerk
 *     account is needed.
 *
 *  2. Real-backend mode (`pnpm e2e:real`, sets E2E_BACKEND=real) — the actual
 *     subscription-management backend (reimagined-garbanzo) started via
 *     `pnpm e2e:server` in that repo: a disposable Postgres test container,
 *     Prisma migrations, and a seed that mirrors mock-server/data.ts (same
 *     names/prices/videos/activation code), on the same port :3011 — so the
 *     front end is unchanged. The backend repo is a sibling checkout; override
 *     its location with E2E_BACKEND_DIR if needed.
 *
 * Because the real backend keys state per Clerk user (one shared e2e user)
 * rather than per session like the mock, real mode runs serially (workers: 1)
 * and the fixtures reset the user's DB state before every test — see
 * e2e-tests/fixtures/index.ts. The specs themselves are identical either way.
 *
 * Servers are started automatically via `webServer`. If you already have them
 * running locally (`pnpm mock` / `pnpm dev`), they are reused instead (except
 * the real backend, which must not collide with a running mock on :3011).
 *
 * Project scope differs per mode, chosen in the npm scripts (package.json):
 *  - mock mode (`pnpm e2e`) runs all four device projects — the fast mock
 *    backend makes cross-device runs (and per-device VRT baselines) cheap;
 *  - real mode (`pnpm e2e:real`) passes `--project chromium` — it validates
 *    the API contract / full-stack flow, and the shared Clerk user forces it
 *    to run serially, so re-running every journey per device would be very
 *    slow for little extra signal.
 *
 * Locally the HTML report (with per-test traces) is always generated, so
 * `npx playwright show-report` works after any run (CI keeps the github
 * reporter).
 */
const REAL_BACKEND = process.env.E2E_BACKEND === 'real'
const BACKEND_DIR = process.env.E2E_BACKEND_DIR ?? '../reimagined-garbanzo'

export default defineConfig({
  testDir: './e2e-tests/tests',
  outputDir: './e2e-tests/test-results',
  // The real backend shares one Clerk user across tests, so journeys must not
  // run in parallel (the per-test DB reset would race).
  fullyParallel: !REAL_BACKEND,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: REAL_BACKEND ? 1 : process.env.CI ? 1 : undefined,
  // Always produce the HTML report locally (open: 'never' — view it with
  // `npx playwright show-report`); CI keeps the github reporter.
  reporter: process.env.CI ? 'github' : [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:3010',
    // The dev server compiles pages on first hit, so allow generous timeouts.
    navigationTimeout: 60_000,
    actionTimeout: 20_000,
    // Record a trace for every test so it can be viewed from the HTML report
    // (the "Trace" link on each test opens the trace viewer). Switch to
    // 'retain-on-failure' if the report gets too heavy — that keeps traces
    // only for tests that fail.
    trace: 'on',
  },
  // All four device projects are defined: mock mode runs them all (VRT
  // baselines are stored per project, e.g. home-signed-out-chromium-darwin.png,
  // …webkit…, …mobile-safari…), while the real-mode npm scripts restrict the
  // run to chromium via `--project chromium` (see package.json).
  // Chromium-based projects launch with `--mute-audio` so videos (YouTube
  // iframe embeds) play silently during e2e runs. WebKit's headless backend
  // produces no audio output, so it needs no flag.
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--mute-audio'] },
      },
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
      use: {
        ...devices['Pixel 7'],
        launchOptions: { args: ['--mute-audio'] },
      },
    },
  ],
  webServer: REAL_BACKEND
    ? [
        {
          // Real backend + test-container DB (started by the backend repo:
          // container → migrations → e2e seed → Express on :3011). Not reused:
          // a leftover process on :3011 is usually the mock server, and
          // silently testing the wrong backend is worse than failing fast.
          command: `pnpm --dir "${BACKEND_DIR}" run e2e:server`,
          url: 'http://localhost:3011/health',
          reuseExistingServer: false,
          timeout: 300_000,
        },
        {
          command: 'pnpm dev',
          url: 'http://localhost:3010',
          reuseExistingServer: !process.env.CI,
          timeout: 180_000,
        },
      ]
    : [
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