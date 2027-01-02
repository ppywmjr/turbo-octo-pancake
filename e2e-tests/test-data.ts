/**
 * Backend-agnostic test data shared by the e2e journeys.
 *
 * The suite runs against two interchangeable backends (see playwright.config.ts):
 *  - the local mock server (`pnpm e2e` — mock-server/data.ts), or
 *  - the real subscription-management backend + a seeded test-container DB
 *    (`pnpm e2e:real` — reimagined-garbanzo/scripts/e2e/start-server.ts).
 *
 * Both seed the same user-visible values (course/plan names, price, video
 * titles, activation codes), which is what the journeys assert. The ids,
 * however, are backend-specific (both use UUID-shaped ids, but different
 * ones). Tests therefore never hardcode ids —
 * they derive them from the DOM (card hrefs) with the helpers below.
 */

/** Names/prices/descriptions seeded identically by both backends. */
export const COURSE_NAME = 'Flutters Online Training Programme'
export const FREE_PLAN_NAME = 'Free Starter Plan'
export const COURSE_DESCRIPTION = 'Master Flutter development from scratch with hands-on projects.'
export const COURSE_PRICE = '£19.99 / month'

/**
 * Activation codes. The mock accepts any code except ones starting with
 * "INVALID" (400); the real backend rejects unknown codes with 400 — so
 * ANY-CODE-WORKS is seeded as a real code in the e2e DB, and INVALID-CODE-123
 * is unknown to both.
 */
export const ACTIVATION_CODE = 'ANY-CODE-WORKS'
export const INVALID_CODE = 'INVALID-CODE-123'

/** The three seeded course videos (order = position in the course). */
export const WATCHED_VIDEO_TITLE = 'Flutter Basics — Getting Started'
export const IN_PROGRESS_VIDEO_TITLE = 'Flutter Basics — Widgets & Layouts'
export const UNTOUCHED_VIDEO_TITLE = 'Flutter Basics — State Management'

/**
 * The seeded saved position for the in-progress video (81s), rendered by
 * formatTime() as "01:21" (zero-padded minutes).
 */
export const SAVED_PROGRESS_SECS = 81
export const SAVED_PROGRESS_TIME = '01:21'

/**
 * The free course's videos, in seeded position order — the signed-out watch
 * journeys' fixtures (prev/next navigation and the "Find your next course"
 * band on free-course pages).
 */
export const FREE_COURSE_VIDEO_TITLES = [
  'Free Starter — Welcome Aboard',
  'Free Starter — Your First App',
] as const

/**
 * Extracts the trailing id segment from an href after `marker`.
 * e.g. courseIdFromHref('/courses/plan-flutter') → 'plan-flutter'
 */
function idAfter(href: string | null, marker: string, what: string): string {
  if (!href) throw new Error(`Could not derive ${what}: href is null`)
  const index = href.indexOf(marker)
  if (index === -1) throw new Error(`Could not derive ${what} from href "${href}"`)
  const id = href.slice(index + marker.length).replace(/\/$/, '')
  if (!id) throw new Error(`Could not derive ${what} from href "${href}"`)
  return id
}

/** The course id from a catalog/detail href like `/courses/{id}`. */
export function courseIdFromHref(href: string | null): string {
  return idAfter(href, '/courses/', 'course id')
}

/** The video id from a player href like `/courses/{id}/videos/{videoId}`. */
export function videoIdFromHref(href: string | null): string {
  return idAfter(href, '/videos/', 'video id')
}

/**
 * ── Drip-release fixtures (real-backend mode only) ─────────────────────────
 *
 * The drip course is NOT part of the shared seed: reimagined-garbanzo's
 * scripts/e2e/drip-setup.ts creates it per test with fixed ids (and
 * reset-state.mjs removes it again before every test), so these journeys
 * never disturb the other journeys' catalogues or VRT baselines. Names and
 * prices must match drip-setup.ts.
 */
export const DRIP_COURSE_NAME = 'Flutters Live Cohort'
export const DRIP_PRICE = '£29.99 / month'
export const DRIP_LESSON_TITLES = [
  'Live Cohort — Lesson One',
  'Live Cohort — Lesson Two',
  'Live Cohort — Lesson Three',
] as const
export const DRIP_TEASER_TITLE = 'Live Cohort — Teaser'

/**
 * ── Admin fixtures (real-backend mode only) ──────────────────────────────
 *
 * The admin journeys (admin-video-management.spec.ts) need content the
 * shared seed does not otherwise carry. reimagined-garbanzo's
 * scripts/e2e/start-server.ts seeds it and reset-state.mjs restores it
 * between tests; the names must match those scripts.
 *
 * The e2e Clerk user is seeded as a SUPER ADMIN for these journeys — the
 * flag only affects the /admin layout, so the other journeys are unaffected.
 */

/** Library video attached to no course ("add existing video" target,
 *  detached-filter fixture). */
export const ADMIN_LIBRARY_VIDEO_TITLE = 'Flutter Basics — Deployment & Shipping'

/** Unpublished course — the admin course list's Draft-badge fixture. */
export const ADMIN_DRAFT_COURSE_NAME = 'E2E Admin Draft Course'

/**
 * Published-but-unlisted course — the direct-link-only fixture for the
 * unlisted-courses journeys (project-planning/unlisted-courses/E2E_TEST_PLAN.md).
 * Seeded by reimagined-garbanzo/scripts/e2e/start-server.ts with the fixed id
 * below (the two must match); the public catalogues never show it, only
 * /admin and the direct link do.
 */
export const E2E_UNLISTED_COURSE_NAME = 'E2E Unlisted Course'
export const E2E_UNLISTED_COURSE_ID = '00000001-0000-4000-8000-000000000006'

/**
 * Title marker for courses the creation journeys create through the admin UI.
 * reset-state.mjs deletes courses with this title between tests (real mode),
 * so a created course never leaks into later journeys' admin lists.
 */
export const E2E_CREATED_COURSE_NAME = 'E2E Created Course'

/** The seeded Flutters-course videos, in seeded position order. */
export const ADMIN_COURSE_VIDEO_TITLES = [
  WATCHED_VIDEO_TITLE,
  IN_PROGRESS_VIDEO_TITLE,
  UNTOUCHED_VIDEO_TITLE,
] as const

/**
 * Formats an ISO instant the way VideoCard renders drip unlock dates
 * (en-GB, Europe/London — e.g. "30 December 2026"), so specs can assert the
 * exact "Unlocks {label}" text without duplicating timezone logic.
 */
export function unlockDateLabel(isoDate: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/London',
  }).format(new Date(isoDate))
}