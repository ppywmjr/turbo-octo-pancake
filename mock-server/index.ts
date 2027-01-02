/**
 * Local mock server for the external "subscription-management" service.
 *
 * Run it alongside the app so you can develop without that backend:
 *   pnpm mock        # starts this server on http://localhost:3011
 *   pnpm dev         # starts the Next.js app on http://localhost:3010
 *
 * It implements every upstream endpoint the app calls (see docs/api-reference.md
 * and app/lib/*), backed by in-memory state seeded from ./data.ts. State is
 * mutated as you use the app (progress updates, activations), and resets on a
 * fresh `pnpm mock`.
 *
 * Plans and courses are separate entities with independent ids, linked
 * many-to-many via `planLinks` in ./data.ts:
 *  - GET /courses and GET /courses/:id attach the linked, active plans to
 *    each course as `plans[]`;
 *  - subscriptions are always to a PLAN; GET /me/courses derives the caller's
 *    courses from their plan subscriptions through the links;
 *  - the /me/… access checks are keyed off that derivation.
 *
 * Subscriptions, video progress and the admin (/admin API) content edits are
 * keyed by the Clerk session id, so each signed-in session (e.g. each e2e
 * device run) is isolated from the others — no shared-state collisions
 * between parallel runs.
 *
 * The /admin namespace mirrors the real backend's admin contract (see
 * reimagined-garbanzo/src/routes/adminRoutes.ts): course list (drafts
 * included), course video order/membership, teasers and the video library —
 * backed by per-session content state seeded from ./data.ts.
 *
 * This is intentionally dependency-free (node:http only) and accepts any request
 * without validating the Clerk Bearer token / internal API key — it's a local
 * dev stub, not a security boundary. The one exception: the /me/ video routes
 * enforce the subscription check and respond 401 when the session has no
 * access, mirroring the backend's access control so the unauthorized-access
 * e2e journey can exercise the app's redirect-to-error flow.
 */

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import {
  courses as seedCourses,
  plans as seedPlans,
  planLinks as seedPlanLinks,
  videosByCourse as seedVideos,
  libraryVideos as seedLibraryVideos,
  FLUTTER_PLAN_ID,
  type Course,
  type Plan,
  type Video,
} from './data.ts'

const PORT = Number(process.env.MOCK_PORT ?? 3011)
/** Plan that any activation code subscribes to (local-dev simplification). */
const ACTIVATION_PLAN_ID = FLUTTER_PLAN_ID

/** The commercial slice of a plan attached to courses as `plans[]`. */
interface PlanSummary {
  id: string
  name: string
  pricePence: number | null
  billingInterval: Plan['billingInterval']
  isFree: boolean
  isActive: boolean
}

/** A course as returned by the API: course fields + freeness + its linked active plans. */
interface CourseWithPlans extends Course {
  /** Derived from the linked free plan — the real backend stores it on the course. */
  isFree: boolean
  plans: PlanSummary[]
}

/**
 * Per-session admin content state (the /admin API). Mirrors the real
 * backend's course-video model: `courseVideos[courseId]` is the course's
 * ordered video list (array order = position, 1-based), `libraryVideos` are
 * the videos on no course, and `teasers` maps a course to its teaser video
 * id. Keyed by Clerk session id like the other mutable state, so parallel
 * e2e runs (and the per-test /__reset) never see each other's edits.
 */
interface AdminSessionState {
  courseVideos: Record<string, Video[]>
  libraryVideos: Video[]
  teasers: Record<string, string | null>
  /** Per-course drip email templates: dayIndex (0-based) → Resend template id. */
  dripTemplates: Record<string, Array<{ dayIndex: number; resendTemplateId: string }>>
  /** Counter for ids of videos created through the admin API. */
  createdCount: number
}

// ── In-memory state (deep-cloned from seed so restarts reset it) ─────────────
const state: {
  plans: Plan[]
  courses: Course[]
  planLinks: { planId: string; courseId: string }[]
  /** Plan subscriptions per Clerk session id. */
  subscribedPlansBySession: Map<string, string[]>
  videosBySession: Map<string, Record<string, Video[]>>
  /** Admin (/admin API) content state per Clerk session id. */
  adminBySession: Map<string, AdminSessionState>
} = {
  plans: structuredClone(seedPlans),
  // The course catalog (id -> title/description), served by GET /courses.
  courses: structuredClone(seedCourses),
  // The many-to-many plan↔course links.
  planLinks: structuredClone(seedPlanLinks),
  // Plan subscriptions are keyed by the Clerk session id so each signed-in
  // session (e.g. each e2e device run) is isolated from the others. A fresh
  // browser signs in with a fresh session, so it always starts with no
  // subscriptions — no shared-state collisions between parallel runs.
  subscribedPlansBySession: new Map(),
  // Video progress is keyed the same way: each session gets its own deep clone
  // of the seeded videos, so one session's playback never leaks into another's
  // (e.g. parallel e2e device runs of the same journey).
  videosBySession: new Map(),
  // Admin edits are isolated the same way — see AdminSessionState.
  adminBySession: new Map(),
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let data = ''
    req.on('data', (chunk: string) => {
      data += chunk
    })
    req.on('end', () => {
      if (!data) return resolve({})
      try {
        resolve(JSON.parse(data))
      } catch {
        resolve({})
      }
    })
  })
}

/** The Clerk session token from the Authorization header (or 'anonymous'). */
function getToken(req: IncomingMessage): string {
  const auth = req.headers.authorization ?? ''
  return auth.startsWith('Bearer ') ? auth.slice('Bearer '.length) : 'anonymous'
}

/**
 * The caller's Clerk session id (`sid` claim) from the JWT, used as a stable
 * per-session key. Clerk re-issues the session token (a new JWT) over the life
 * of a session, so keying by the raw token would split one session's state
 * across multiple keys; the session id is stable for the whole session.
 * Falls back to the raw token when the JWT can't be parsed (e.g. 'anonymous').
 */
function getSessionId(req: IncomingMessage): string {
  const token = getToken(req)
  if (token === 'anonymous') return token
  try {
    const payload = token.split('.')[1]
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return typeof json.sid === 'string' ? json.sid : token
  } catch {
    return token
  }
}

/** The linked, active plans of a course, in its `plans[]` shape. */
function plansForCourse(courseId: string): PlanSummary[] {
  const linkedPlanIds = state.planLinks
    .filter((link) => link.courseId === courseId)
    .map((link) => link.planId)
  return state.plans
    .filter((plan) => plan.isActive && linkedPlanIds.includes(plan.id))
    .map((plan) => ({
      id: plan.id,
      name: plan.name,
      pricePence: plan.pricePence,
      billingInterval: plan.billingInterval,
      isFree: plan.isFree,
      isActive: plan.isActive,
    }))
}

/** A course with its commercial info (and derived freeness) attached. */
function courseWithPlans(course: Course): CourseWithPlans {
  return { ...course, isFree: isFreeCourse(course.id), plans: plansForCourse(course.id) }
}

/** The catalog sorted by sortOrder (the order courses are published). */
function catalogSorted(): Course[] {
  return [...state.courses].sort((a, b) => a.sortOrder - b.sortOrder)
}

/** Published, listed courses only — what the public catalog serves. Unlisted
 *  courses are reachable solely via their direct link (GET /courses/:id). */
function publishedSorted(): Course[] {
  return catalogSorted().filter((course) => course.isPublished && !course.isUnlisted)
}

/** Whether a course is granted by a free plan (the mock's isFree proxy). */
function isFreeCourse(courseId: string): boolean {
  return state.planLinks.some(
    (link) =>
      link.courseId === courseId &&
      state.plans.some((p) => p.id === link.planId && p.isFree),
  )
}

// ── Admin (/admin API) helpers ──────────────────────────────────────────────

/**
 * The caller's admin content state (created on first access from the seed).
 * Array order within `courseVideos[courseId]` IS the course order — the mock
 * has no explicit position column, position = index + 1.
 */
function getAdminState(req: IncomingMessage): AdminSessionState {
  const sessionId = getSessionId(req)
  let adminState = state.adminBySession.get(sessionId)
  if (!adminState) {
    adminState = {
      courseVideos: structuredClone(seedVideos),
      libraryVideos: structuredClone(seedLibraryVideos),
      teasers: {},
      dripTemplates: {},
      createdCount: 0,
    }
    state.adminBySession.set(sessionId, adminState)
  }
  return adminState
}

/** Every video the session's admin state knows, across courses + library. */
function allAdminVideos(adminState: AdminSessionState): Video[] {
  return [
    ...Object.values(adminState.courseVideos).flat(),
    ...adminState.libraryVideos,
  ]
}

/** Find a video by id across courses and the library. */
function findAdminVideo(
  adminState: AdminSessionState,
  videoId: string,
): Video | undefined {
  return allAdminVideos(adminState).find((v) => v.id === videoId)
}

/** Remove a video from whichever course/library list holds it. */
function removeAdminVideo(adminState: AdminSessionState, videoId: string): Video | undefined {
  for (const courseId of Object.keys(adminState.courseVideos)) {
    const list = adminState.courseVideos[courseId]
    const index = list.findIndex((v) => v.id === videoId)
    if (index !== -1) return list.splice(index, 1)[0]
  }
  const libIndex = adminState.libraryVideos.findIndex((v) => v.id === videoId)
  if (libIndex !== -1) return adminState.libraryVideos.splice(libIndex, 1)[0]
  return undefined
}

/** A video in admin API shape, with its 1-based position within a course. */
function adminVideoShape(video: Video, position: number) {
  return {
    id: video.id,
    title: video.title,
    url: video.url,
    thumbnail: video.thumbnail,
    position,
  }
}

/** Resolve a course's teaser video object (if set) to its API shape. */
function adminTeaserVideo(
  adminState: AdminSessionState,
  courseId: string,
): { id: string; title: string; url: string; thumbnail: string } | null {
  const teaserId = adminState.teasers[courseId]
  if (!teaserId) return null
  const video = findAdminVideo(adminState, teaserId)
  if (!video) return null
  return { id: video.id, title: video.title, url: video.url, thumbnail: video.thumbnail }
}

/** A course in the admin API shape (management fields included). */
function adminCourseShape(
  adminState: AdminSessionState,
  course: Course,
) {
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    thumbnail: course.thumbnail,
    sortOrder: course.sortOrder,
    isFree: isFreeCourse(course.id),
    isPublished: course.isPublished,
    isUnlisted: course.isUnlisted ?? false,
    // The mock seed has no daily-drip course; the real backend exposes the
    // course's release config so the admin page can gate the drip-template
    // section on it.
    releaseMode: 'instant' as const,
    videoReleaseDayCount: null,
    videoCount: (adminState.courseVideos[course.id] ?? []).length,
    teaserVideo: adminTeaserVideo(adminState, course.id),
    plans: plansForCourse(course.id),
  }
}

/** The caller's plan subscriptions (per session; created on first access). */
function getSubscribedPlans(req: IncomingMessage): string[] {
  const sessionId = getSessionId(req)
  let plans = state.subscribedPlansBySession.get(sessionId)
  if (!plans) {
    plans = []
    state.subscribedPlansBySession.set(sessionId, plans)
  }
  return plans
}

/**
 * The courses the caller can access: every catalog course linked (via
 * planLinks) to one of their subscribed plans. This is the only source of
 * subscription state — never a comparison of course ids against plan ids.
 */
function getCoursesForSession(req: IncomingMessage): Course[] {
  const subscribed = getSubscribedPlans(req)
  const grantedCourseIds = new Set(
    state.planLinks
      .filter((link) => subscribed.includes(link.planId))
      .map((link) => link.courseId),
  )
  return catalogSorted().filter((course) => grantedCourseIds.has(course.id))
}

/**
 * Access check for the /me/ video routes: the caller must have a subscription
 * to a plan that grants the course, mirroring the real backend's access
 * control. The unauthorized-access journey (wireframe/user-journeys/
 * error-unauthorized-access.html) models the denial as a 401, which is what
 * the app's BFF redirects on (see app/courses/[id]/videos/page.tsx).
 */
function requireCourseAccess(req: IncomingMessage, courseId: string, res: ServerResponse): boolean {
  const course = state.courses.find((c) => c.id === courseId)
  if (!course) {
    sendJson(res, 404, { success: false, error: 'Course not found' })
    return false
  }
  const subscribed = getSubscribedPlans(req)
  const granted = state.planLinks.some(
    (link) => link.courseId === courseId && subscribed.includes(link.planId),
  )
  if (!granted) {
    sendJson(res, 401, { success: false, error: 'Unauthorized' })
    return false
  }
  return true
}

/**
 * The caller's videos (per session; seeded on first access). Each session
 * gets its own deep clone of the seed, so progress updates from one session
 * (e.g. one e2e device run) never affect another — the same isolation as
 * subscribedPlansBySession.
 */
function getVideos(req: IncomingMessage, courseId: string): Video[] {
  const sessionId = getSessionId(req)
  let byCourse = state.videosBySession.get(sessionId)
  if (!byCourse) {
    byCourse = structuredClone(seedVideos)
    state.videosBySession.set(sessionId, byCourse)
  }
  return byCourse[courseId] ?? []
}

// ── Handlers ──────────────────────────────────────────────────────────────────
function handlePlans(res: ServerResponse) {
  sendJson(res, 200, { success: true, data: state.plans })
}

function handleCatalog(url: URL, res: ServerResponse) {
  const limit = Number(url.searchParams.get('limit') ?? 20) || 20
  const offset = Number(url.searchParams.get('offset') ?? 0) || 0
  // Public catalog: published courses only (drafts are admin-only).
  const all = publishedSorted().map(courseWithPlans)
  const total = all.length
  const page = all.slice(offset, offset + limit)
  sendJson(res, 200, {
    success: true,
    data: page,
    pagination: { total, limit, offset, hasMore: offset + limit < total },
  })
}

function handleCourse(courseId: string, res: ServerResponse) {
  const course = state.courses.find((c) => c.id === courseId)
  // Unpublished courses 404 publicly, mirroring the real backend.
  if (!course || !course.isPublished) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }
  sendJson(res, 200, { success: true, data: courseWithPlans(course) })
}

function handleMyCourses(req: IncomingMessage, url: URL, res: ServerResponse) {
  const limit = Number(url.searchParams.get('limit') ?? 20) || 20
  const offset = Number(url.searchParams.get('offset') ?? 0) || 0
  const courses = getCoursesForSession(req).map(courseWithPlans)
  const total = courses.length
  const page = courses.slice(offset, offset + limit)
  sendJson(res, 200, {
    success: true,
    data: page,
    pagination: { total, limit, offset, hasMore: offset + limit < total },
  })
}

async function handleSubscriptions(req: IncomingMessage, res: ServerResponse) {
  const body = await readBody(req)
  const code = typeof body.activationCode === 'string' ? body.activationCode : ''
  if (!code) {
    return sendJson(res, 400, { success: false, error: 'Invalid code' })
  }
  // Codes starting with "INVALID" are rejected with a 400, mirroring the real
  // backend's response for an unknown code (exercised by the invalid-
  // activation-code e2e journey). Any other non-empty code is accepted.
  if (code.toUpperCase().startsWith('INVALID')) {
    return sendJson(res, 400, { success: false, error: 'Invalid code' })
  }

  // The back end resolves which plan the code belongs to; the mock maps every
  // valid code to the Flutter plan (local-dev simplification).
  const targetPlan = state.plans.find((p) => p.id === ACTIVATION_PLAN_ID) ?? state.plans[0]
  if (!targetPlan) {
    return sendJson(res, 404, { success: false, error: 'No plan available to activate' })
  }

  const subscribed = getSubscribedPlans(req)
  if (subscribed.includes(targetPlan.id)) {
    return sendJson(res, 409, {
      success: false,
      error: 'You already have a subscription to this plan',
    })
  }

  subscribed.push(targetPlan.id)

  sendJson(res, 201, { success: true })
}

/**
 * Public syllabus (no auth): serves the static seed with the real backend's
 * `isLocked` contract — a free course's videos are unlocked for everyone (the
 * mock seed has no teasers, so "free" is the only unlock path), everything
 * else is locked. Progress is per-session and never exposed here.
 */
function handlePublicSyllabus(courseId: string, res: ServerResponse) {
  const videos = seedVideos[courseId] ?? []
  const isLocked = !isFreeCourse(courseId)
  sendJson(res, 200, {
    success: true,
    data: videos.map((video) => ({ ...video, isLocked })),
  })
}

/**
 * Public single-video read (no auth) — mirrors the real backend's contract:
 * videos of a free course are served to anyone; a paid course's video is
 * locked (403) unless it is the course's teaser video. The mock seed has no
 * teasers, so paid-course videos are always 403 here — which is what makes
 * the app bounce signed-out visitors from a locked watch URL to the course
 * detail page (the subscribe funnel) instead of showing a sign-in wall.
 */
function handlePublicVideo(courseId: string, videoId: string, res: ServerResponse) {
  const course = state.courses.find((c) => c.id === courseId)
  if (!course) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }
  const videos = seedVideos[courseId] ?? []
  const video = videos.find((v) => v.id === videoId)
  if (!video) {
    return sendJson(res, 404, { success: false, error: 'Video not found' })
  }
  if (!isFreeCourse(courseId)) {
    return sendJson(res, 403, { success: false, error: 'Subscription required' })
  }
  sendJson(res, 200, {
    success: true,
    data: {
      id: video.id,
      title: video.title,
      url: video.url,
      thumbnail: video.thumbnail,
    },
  })
}

function handleMyCourseVideos(req: IncomingMessage, courseId: string, res: ServerResponse) {
  const videos = getVideos(req, courseId)
  sendJson(res, 200, { success: true, data: videos })
}

function handleMyVideo(req: IncomingMessage, courseId: string, videoId: string, res: ServerResponse) {
  const videos = getVideos(req, courseId)
  const video = videos.find((v) => v.id === videoId)
  if (!video) {
    return sendJson(res, 404, { success: false, error: 'Video not found' })
  }
  sendJson(res, 200, { success: true, data: video })
}

async function handleProgress(
  req: IncomingMessage,
  courseId: string,
  videoId: string,
  res: ServerResponse,
) {
  const body = await readBody(req)
  const videos = getVideos(req, courseId)
  const video = videos.find((v) => v.id === videoId)
  if (!video) {
    return sendJson(res, 404, { success: false, error: 'Video not found' })
  }
  if (typeof body.progressSecs === 'number') video.progressSecs = body.progressSecs
  if (typeof body.watched === 'boolean') video.watched = body.watched
  res.writeHead(204).end()
}

function handleSubscribe(planId: string, res: ServerResponse) {
  const plan = state.plans.find((p) => p.id === planId)
  if (!plan) {
    return sendJson(res, 404, { success: false, error: 'Plan not found' })
  }
  sendJson(res, 200, { checkoutUrl: `https://checkout.example.com/mock/${planId}` })
}

function handleSignup(_req: IncomingMessage, res: ServerResponse) {
  // The app only cares that this returns a 2xx (it expects 202).
  res.writeHead(202).end()
}

// ── Admin handlers (/admin API + GET /me) ────────────────────────────────────
//
// These mirror the real backend's admin contract (reimagined-garbanzo's
// src/routes/adminRoutes.ts) closely enough for the admin e2e journeys:
// same paths, envelopes, status codes and error messages. Content edits are
// per-session (AdminSessionState), so parallel journeys never see them.

/** GET /me — the caller's profile. The mock has no real users: always a
 *  super admin, which is what the admin gate (and the e2e journeys) need. */
function handleMe(_req: IncomingMessage, res: ServerResponse) {
  sendJson(res, 200, {
    success: true,
    data: {
      id: 'mock-user',
      email: 'mock@example.com',
      displayName: null,
      superAdmin: true,
    },
  })
}

function parsePage(url: URL): { limit: number; offset: number } {
  return {
    limit: Number(url.searchParams.get('limit') ?? 20) || 20,
    offset: Number(url.searchParams.get('offset') ?? 0) || 0,
  }
}

function sendPage(
  res: ServerResponse,
  items: unknown[],
  { limit, offset }: { limit: number; offset: number },
) {
  const total = items.length
  sendJson(res, 200, {
    success: true,
    data: items.slice(offset, offset + limit),
    pagination: { total, limit, offset, hasMore: offset + limit < total },
  })
}

/** GET /admin/courses — every course (drafts included) for the admin list. */
function handleAdminCourses(req: IncomingMessage, url: URL, res: ServerResponse) {
  const adminState = getAdminState(req)
  const all = catalogSorted().map((course) => adminCourseShape(adminState, course))
  sendPage(res, all, parsePage(url))
}

/** GET /admin/courses/:id — one course (draft or published). */
function handleAdminCourse(req: IncomingMessage, courseId: string, res: ServerResponse) {
  const adminState = getAdminState(req)
  const course = state.courses.find((c) => c.id === courseId)
  if (!course) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }
  sendJson(res, 200, { success: true, data: adminCourseShape(adminState, course) })
}

/**
 * PATCH /admin/courses/:id — update course details (the /admin alias of the
 * real backend's PATCH /courses/:id). Whitelisted editable fields only;
 * an empty patch is a 400, mirroring the backend's "at least one field".
 */
async function handleUpdateCourse(
  req: IncomingMessage,
  courseId: string,
  res: ServerResponse,
) {
  const body = await readBody(req)
  const course = state.courses.find((c) => c.id === courseId)
  if (!course) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }

  let applied = false
  if (typeof body.title === 'string' && body.title) {
    course.title = body.title
    applied = true
  }
  if (typeof body.description === 'string') {
    course.description = body.description
    applied = true
  }
  if (typeof body.thumbnail === 'string' && body.thumbnail) {
    course.thumbnail = body.thumbnail
    applied = true
  }
  if (typeof body.sortOrder === 'number' && Number.isInteger(body.sortOrder) && body.sortOrder >= 0) {
    course.sortOrder = body.sortOrder
    applied = true
  }
  if (typeof body.isPublished === 'boolean') {
    course.isPublished = body.isPublished
    applied = true
  }
  if (typeof body.isUnlisted === 'boolean') {
    // Mirrors the backend guard: an unlisted course must be published (the
    // state is checked after isPublished is applied, so {isPublished: true,
    // isUnlisted: true} in one patch is valid).
    if (body.isUnlisted && !course.isPublished) {
      return sendJson(res, 400, { success: false, error: 'An unlisted course must be published' })
    }
    course.isUnlisted = body.isUnlisted
    applied = true
  }
  // isFree is accepted but not persisted here: the mock derives a course's
  // freeness from its linked plans (isFreeCourse), not a course column, so
  // there is nothing to write. The real backend stores it on the course.
  if (typeof body.isFree === 'boolean') {
    applied = true
  }
  if (!applied) {
    return sendJson(res, 400, { success: false, error: 'At least one field is required' })
  }

  sendJson(res, 200, { success: true, data: adminCourseShape(getAdminState(req), course) })
}

/**
 * POST /admin/courses — create a course (the /admin alias of the backend's
 * POST /courses). Validates title and the unlisted-requires-published guard;
 * sortOrder defaults to one past the current maximum.
 */
async function handleCreateCourse(req: IncomingMessage, res: ServerResponse) {
  const body = await readBody(req)
  if (typeof body.title !== 'string' || !body.title) {
    return sendJson(res, 400, { success: false, error: 'Title is required' })
  }
  const isPublished = body.isPublished === true
  if (body.isUnlisted === true && !isPublished) {
    return sendJson(res, 400, { success: false, error: 'An unlisted course must be published' })
  }
  const maxSortOrder = state.courses.reduce((max, c) => Math.max(max, c.sortOrder), 0)
  const course: Course = {
    id: crypto.randomUUID(),
    title: body.title,
    description: typeof body.description === 'string' ? body.description : null,
    thumbnail: typeof body.thumbnail === 'string' && body.thumbnail ? body.thumbnail : null,
    sortOrder:
      typeof body.sortOrder === 'number' && Number.isInteger(body.sortOrder) && body.sortOrder >= 0
        ? body.sortOrder
        : maxSortOrder + 1,
    isPublished,
    isUnlisted: body.isUnlisted === true,
  }
  state.courses.push(course)
  sendJson(res, 201, { success: true, data: { id: course.id, title: course.title } })
}

/** GET /admin/courses/:id/videos — the ordered course videos. */
function handleAdminCourseVideos(req: IncomingMessage, courseId: string, url: URL, res: ServerResponse) {
  const adminState = getAdminState(req)
  if (!state.courses.some((c) => c.id === courseId)) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }
  const videos = (adminState.courseVideos[courseId] ?? []).map((video, index) =>
    adminVideoShape(video, index + 1),
  )
  sendPage(res, videos, parsePage(url))
}

/**
 * POST /admin/courses/:id/videos — attach an existing video ({videoId}) or
 * create-and-attach a new one ({video: {title, url, thumbnail?}}).
 */
async function handleAddCourseVideo(
  req: IncomingMessage,
  courseId: string,
  res: ServerResponse,
) {
  const body = await readBody(req)
  const adminState = getAdminState(req)
  if (!state.courses.some((c) => c.id === courseId)) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }

  const courseList = (adminState.courseVideos[courseId] ??= [])

  if (typeof body.videoId === 'string') {
    const video = findAdminVideo(adminState, body.videoId)
    if (!video) {
      return sendJson(res, 404, { success: false, error: 'Video not found' })
    }
    if (courseList.some((v) => v.id === video.id)) {
      return sendJson(res, 409, { success: false, error: 'Video is already on this course' })
    }
    // Attach: move it out of the library (it is on a course now) and append.
    removeAdminVideo(adminState, video.id)
    courseList.push(video)
    return sendJson(res, 201, {
      success: true,
      data: adminVideoShape(video, courseList.length),
    })
  }

  const videoBody = body.video as
    | { title?: unknown; url?: unknown; thumbnail?: unknown }
    | undefined
  if (
    !videoBody ||
    typeof videoBody.title !== 'string' ||
    !videoBody.title ||
    typeof videoBody.url !== 'string' ||
    !videoBody.url
  ) {
    return sendJson(res, 400, { success: false, error: 'Invalid input' })
  }
  const video: Video = {
    // UUID-shaped like the real backend's generated ids (the admin BFF's
    // apply-draft validation assumes uuid-shaped video ids).
    id: `b2000000-0000-4000-8000-${String(adminState.createdCount++).padStart(12, '0')}`,
    title: videoBody.title,
    url: videoBody.url,
    thumbnail: typeof videoBody.thumbnail === 'string' ? videoBody.thumbnail : '',
    watched: false,
    progressSecs: 0,
  }
  courseList.push(video)
  return sendJson(res, 201, {
    success: true,
    data: adminVideoShape(video, courseList.length),
  })
}

/**
 * DELETE /admin/courses/:id/videos/:videoId — detach. The video moves to the
 * library (it becomes a detached video, like the real backend), it is not
 * deleted.
 */
function handleRemoveCourseVideo(
  req: IncomingMessage,
  courseId: string,
  videoId: string,
  res: ServerResponse,
) {
  const adminState = getAdminState(req)
  const courseList = adminState.courseVideos[courseId] ?? []
  const index = courseList.findIndex((v) => v.id === videoId)
  if (index === -1) {
    return sendJson(res, 404, { success: false, error: 'Video is not on this course' })
  }
  const [video] = courseList.splice(index, 1)
  // Detached videos live on in the library.
  if (!adminState.libraryVideos.some((v) => v.id === video.id)) {
    adminState.libraryVideos.push(video)
  }
  // A detached teaser stops being the teaser.
  if (adminState.teasers[courseId] === videoId) {
    adminState.teasers[courseId] = null
  }
  res.writeHead(204).end()
}

/** PUT /admin/courses/:id/video-order — full reorder (exact permutation). */
async function handleVideoOrder(
  req: IncomingMessage,
  courseId: string,
  res: ServerResponse,
) {
  const body = await readBody(req)
  const adminState = getAdminState(req)
  if (!state.courses.some((c) => c.id === courseId)) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }
  const courseList = adminState.courseVideos[courseId] ?? []
  const videoIds = body.videoIds
  if (
    !Array.isArray(videoIds) ||
    videoIds.length === 0 ||
    !videoIds.every((id) => typeof id === 'string')
  ) {
    return sendJson(res, 400, {
      success: false,
      error: 'videoIds must be a non-empty array of video IDs',
    })
  }
  const currentIds = courseList.map((v) => v.id)
  const proposed = new Set(videoIds)
  const isPermutation =
    videoIds.length === currentIds.length &&
    currentIds.every((id) => proposed.has(id))
  if (!isPermutation) {
    return sendJson(res, 400, {
      success: false,
      error: 'videoIds must be an exact reordering of the course videos',
    })
  }
  const byId = new Map(courseList.map((v) => [v.id, v]))
  adminState.courseVideos[courseId] = videoIds.map((id) => byId.get(id as string)!)
  sendJson(res, 200, { success: true, data: { videoIds } })
}

/** PUT /admin/courses/:id/teaser — set ({videoId}) or clear ({videoId: null}). */
async function handleTeaser(
  req: IncomingMessage,
  courseId: string,
  res: ServerResponse,
) {
  const body = await readBody(req)
  const adminState = getAdminState(req)
  if (!state.courses.some((c) => c.id === courseId)) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }
  if (!('videoId' in body) || (body.videoId !== null && typeof body.videoId !== 'string')) {
    return sendJson(res, 400, { success: false, error: 'videoId must be a UUID or null' })
  }
  if (body.videoId === null) {
    adminState.teasers[courseId] = null
    return sendJson(res, 200, { success: true, data: { teaserVideoId: null } })
  }
  const onCourse = (adminState.courseVideos[courseId] ?? []).some(
    (v) => v.id === body.videoId,
  )
  if (!onCourse) {
    return sendJson(res, 400, { success: false, error: 'Teaser video must belong to this course' })
  }
  adminState.teasers[courseId] = body.videoId
  sendJson(res, 200, { success: true, data: { teaserVideoId: body.videoId } })
}

/** GET /admin/courses/:id/drip-templates — the course's per-day templates. */
function handleListDripTemplates(
  req: IncomingMessage,
  courseId: string,
  res: ServerResponse,
) {
  const adminState = getAdminState(req)
  if (!state.courses.some((c) => c.id === courseId)) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }
  const templates = [...(adminState.dripTemplates[courseId] ?? [])].sort(
    (a, b) => a.dayIndex - b.dayIndex,
  )
  sendJson(res, 200, { success: true, data: templates })
}

/** PUT /admin/courses/:id/drip-templates/:dayIndex — upsert one day's id. */
async function handleSetDripTemplate(
  req: IncomingMessage,
  courseId: string,
  dayIndexRaw: string,
  res: ServerResponse,
) {
  const body = await readBody(req)
  const adminState = getAdminState(req)
  if (!state.courses.some((c) => c.id === courseId)) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }
  const dayIndex = Number(dayIndexRaw)
  if (
    !Number.isInteger(dayIndex) ||
    dayIndex < 0 ||
    typeof body.resendTemplateId !== 'string' ||
    body.resendTemplateId.trim() === ''
  ) {
    return sendJson(res, 400, { success: false, error: 'Invalid input' })
  }
  const templates = adminState.dripTemplates[courseId] ?? []
  const existing = templates.find((t) => t.dayIndex === dayIndex)
  if (existing) {
    existing.resendTemplateId = body.resendTemplateId.trim()
  } else {
    templates.push({ dayIndex, resendTemplateId: body.resendTemplateId.trim() })
  }
  adminState.dripTemplates[courseId] = templates
  sendJson(res, 200, {
    success: true,
    data: { dayIndex, resendTemplateId: body.resendTemplateId.trim() },
  })
}

/** DELETE /admin/courses/:id/drip-templates/:dayIndex — clear one day. */
function handleDeleteDripTemplate(
  req: IncomingMessage,
  courseId: string,
  dayIndexRaw: string,
  res: ServerResponse,
) {
  const adminState = getAdminState(req)
  if (!state.courses.some((c) => c.id === courseId)) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }
  const dayIndex = Number(dayIndexRaw)
  const templates = adminState.dripTemplates[courseId] ?? []
  const index = templates.findIndex((t) => t.dayIndex === dayIndex)
  if (index === -1) {
    return sendJson(res, 404, { success: false, error: 'No template configured for that day' })
  }
  templates.splice(index, 1)
  res.writeHead(204).end()
}

/**
 * POST /internal/drip/emails — the drip email pass trigger. The mock has no
 * subscribers to email; it returns the same zeroed result shape the real
 * backend reports for an empty catalogue.
 */
function handleRunDripEmails(_req: IncomingMessage, res: ServerResponse) {
  sendJson(res, 200, {
    success: true,
    data: {
      sent: 0,
      failed: 0,
      skipped: 0,
      dryRun: false,
      courses: 0,
      subscriptions: 0,
    },
  })
}

/** GET /admin/videos — library search (title substring, detached filter). */
function handleAdminVideos(req: IncomingMessage, url: URL, res: ServerResponse) {
  const adminState = getAdminState(req)
  const search = url.searchParams.get('search')?.toLowerCase()
  const detachedOnly = url.searchParams.get('detached') === 'true'

  const courseTitleById = new Map(state.courses.map((c) => [c.id, c.title]))
  const rows: Array<{
    id: string
    title: string
    url: string
    thumbnail: string
    courseCount: number
    courses: Array<{ id: string; title: string }>
  }> = []

  const pushRow = (video: Video, courses: Array<{ id: string; title: string }>) => {
    if (search && !video.title.toLowerCase().includes(search)) return
    if (detachedOnly && courses.length > 0) return
    rows.push({
      id: video.id,
      title: video.title,
      url: video.url,
      thumbnail: video.thumbnail,
      courseCount: courses.length,
      courses,
    })
  }

  for (const [courseId, videos] of Object.entries(adminState.courseVideos)) {
    const title = courseTitleById.get(courseId) ?? courseId
    for (const video of videos) {
      pushRow(video, [{ id: courseId, title }])
    }
  }
  for (const video of adminState.libraryVideos) {
    pushRow(video, [])
  }

  const { limit, offset } = parsePage(url)
  sendPage(res, rows, { limit, offset })
}

/** POST /admin/videos — create a library video (starts detached). */
async function handleCreateVideo(req: IncomingMessage, res: ServerResponse) {
  const body = await readBody(req)
  if (
    typeof body.title !== 'string' ||
    !body.title ||
    typeof body.url !== 'string' ||
    !body.url
  ) {
    return sendJson(res, 400, { success: false, error: 'Invalid input' })
  }
  const adminState = getAdminState(req)
  const video: Video = {
    // UUID-shaped like the real backend's generated ids (the admin BFF's
    // apply-draft validation assumes uuid-shaped video ids).
    id: `b2000000-0000-4000-8000-${String(adminState.createdCount++).padStart(12, '0')}`,
    title: body.title,
    url: body.url,
    thumbnail: typeof body.thumbnail === 'string' ? body.thumbnail : '',
    watched: false,
    progressSecs: 0,
  }
  adminState.libraryVideos.push(video)
  sendJson(res, 201, {
    success: true,
    data: {
      id: video.id,
      title: video.title,
      url: video.url,
      thumbnail: video.thumbnail,
    },
  })
}

/** PATCH /admin/videos/:id — update title/url/thumbnail. */
async function handleUpdateVideo(
  req: IncomingMessage,
  videoId: string,
  res: ServerResponse,
) {
  const body = await readBody(req)
  const adminState = getAdminState(req)
  const video = findAdminVideo(adminState, videoId)
  if (!video) {
    return sendJson(res, 404, { success: false, error: 'Video not found' })
  }
  if (
    typeof body.title === 'string' &&
    body.title
  ) {
    video.title = body.title
  }
  if (typeof body.url === 'string' && body.url) {
    video.url = body.url
  }
  if (typeof body.thumbnail === 'string') {
    video.thumbnail = body.thumbnail
  }
  sendJson(res, 200, {
    success: true,
    data: {
      id: video.id,
      title: video.title,
      url: video.url,
      thumbnail: video.thumbnail,
    },
  })
}

/**
 * Dev convenience: clear per-session state (subscriptions + video progress)
 * AND restore the global catalogue (course fields + created courses) to the
 * seed. Accepts an optional `{ sessionId }` JSON body to clear a single Clerk
 * session's state (used by the e2e fixtures when several tests share one
 * worker-level sign-in); without it, every session is cleared — the same
 * semantics as a server restart.
 *
 * The catalogue reset matters because course fields (sortOrder, description,
 * published/unlisted/free flags) and the course list itself are GLOBAL to
 * this server, not per-session: an admin journey that mutates them and then
 * fails mid-test would otherwise poison every later test (a wrong catalogue
 * order, a stale description, a leaked created course). Restoring on every
 * reset gives those journeys the same fresh start the per-session state gets.
 * Caveat: this makes concurrent admin-catalogue mutations against one mock
 * server unsafe — the e2e suite runs serially (CI and locally).
 */
async function handleReset(req: IncomingMessage, res: ServerResponse) {
  const body = await readBody(req)
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId : undefined
  if (sessionId) {
    state.subscribedPlansBySession.delete(sessionId)
    state.videosBySession.delete(sessionId)
    state.adminBySession.delete(sessionId)
  } else {
    state.subscribedPlansBySession.clear()
    state.videosBySession.clear()
    state.adminBySession.clear()
  }
  state.courses = structuredClone(seedCourses)
  state.planLinks = structuredClone(seedPlanLinks)
  sendJson(res, 200, { success: true })
}

// ── Router ────────────────────────────────────────────────────────────────────
async function route(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`)
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const method = (req.method ?? 'GET').toUpperCase()
  const segments = path.split('/').filter(Boolean)

  console.log(`[mock] ${method} ${path}`)

  if (method === 'GET' && segments.join('/') === 'plans') return handlePlans(res)
  if (method === 'GET' && segments.join('/') === 'courses') return handleCatalog(url, res)
  if (method === 'GET' && segments.join('/') === 'me/courses') return handleMyCourses(req, url, res)
  if (method === 'POST' && segments.join('/') === 'me/subscriptions')
    return handleSubscriptions(req, res)

  // ── Admin API (mirrors the real backend's /admin namespace) ──
  if (method === 'GET' && segments.join('/') === 'me') return handleMe(req, res)
  if (method === 'POST' && segments.join('/') === 'admin/courses')
    return handleCreateCourse(req, res)
  if (method === 'GET' && segments.join('/') === 'admin/courses')
    return handleAdminCourses(req, url, res)
  if (method === 'GET' && segments.length === 3 && segments[0] === 'admin' && segments[1] === 'courses')
    return handleAdminCourse(req, segments[2], res)
  if (
    method === 'PATCH' &&
    segments.length === 3 &&
    segments[0] === 'admin' &&
    segments[1] === 'courses'
  )
    return handleUpdateCourse(req, segments[2], res)
  if (
    method === 'GET' &&
    segments.length === 4 &&
    segments[0] === 'admin' &&
    segments[1] === 'courses' &&
    segments[3] === 'videos'
  )
    return handleAdminCourseVideos(req, segments[2], url, res)
  if (
    method === 'POST' &&
    segments.length === 4 &&
    segments[0] === 'admin' &&
    segments[1] === 'courses' &&
    segments[3] === 'videos'
  )
    return handleAddCourseVideo(req, segments[2], res)
  if (
    method === 'DELETE' &&
    segments.length === 5 &&
    segments[0] === 'admin' &&
    segments[1] === 'courses' &&
    segments[3] === 'videos'
  )
    return handleRemoveCourseVideo(req, segments[2], segments[4], res)
  if (
    method === 'PUT' &&
    segments.length === 4 &&
    segments[0] === 'admin' &&
    segments[1] === 'courses' &&
    segments[3] === 'video-order'
  )
    return handleVideoOrder(req, segments[2], res)
  if (
    method === 'PUT' &&
    segments.length === 4 &&
    segments[0] === 'admin' &&
    segments[1] === 'courses' &&
    segments[3] === 'teaser'
  )
    return handleTeaser(req, segments[2], res)
  if (
    method === 'GET' &&
    segments.length === 4 &&
    segments[0] === 'admin' &&
    segments[1] === 'courses' &&
    segments[3] === 'drip-templates'
  )
    return handleListDripTemplates(req, segments[2], res)
  if (
    method === 'PUT' &&
    segments.length === 5 &&
    segments[0] === 'admin' &&
    segments[1] === 'courses' &&
    segments[3] === 'drip-templates'
  )
    return handleSetDripTemplate(req, segments[2], segments[4], res)
  if (
    method === 'DELETE' &&
    segments.length === 5 &&
    segments[0] === 'admin' &&
    segments[1] === 'courses' &&
    segments[3] === 'drip-templates'
  )
    return handleDeleteDripTemplate(req, segments[2], segments[4], res)
  if (method === 'POST' && segments.join('/') === 'internal/drip/emails')
    return handleRunDripEmails(req, res)
  if (method === 'GET' && segments.join('/') === 'admin/videos')
    return handleAdminVideos(req, url, res)
  if (method === 'POST' && segments.join('/') === 'admin/videos')
    return handleCreateVideo(req, res)
  if (
    method === 'PATCH' &&
    segments.length === 3 &&
    segments[0] === 'admin' &&
    segments[1] === 'videos'
  )
    return handleUpdateVideo(req, segments[2], res)

  if (method === 'GET' && segments.length === 2 && segments[0] === 'courses')
    return handleCourse(segments[1], res)

  // Public syllabus endpoint (no auth) — used by the course detail page to
  // show a locked syllabus preview to users who are not enrolled.
  if (method === 'GET' && segments.length === 3 && segments[0] === 'courses' && segments[2] === 'videos')
    return handlePublicSyllabus(segments[1], res)

  // Public single-video endpoint (no auth) — used by the watch page's
  // free-preview flow and to bounce signed-out visitors off locked videos.
  if (method === 'GET' && segments.length === 4 && segments[0] === 'courses' && segments[2] === 'videos')
    return handlePublicVideo(segments[1], segments[3], res)

  if (method === 'GET' && segments.length === 4 && segments[0] === 'me' && segments[1] === 'courses' && segments[3] === 'videos') {
    if (!requireCourseAccess(req, segments[2], res)) return
    return handleMyCourseVideos(req, segments[2], res)
  }

  if (method === 'GET' && segments.length === 5 && segments[0] === 'me' && segments[1] === 'courses' && segments[3] === 'videos') {
    if (!requireCourseAccess(req, segments[2], res)) return
    return handleMyVideo(req, segments[2], segments[4], res)
  }

  if (method === 'POST' && segments.length === 6 && segments[0] === 'me' && segments[1] === 'courses' && segments[3] === 'videos' && segments[5] === 'progress')
    return handleProgress(req, segments[2], segments[4], res)

  if (method === 'POST' && segments.length === 3 && segments[0] === 'plans' && segments[2] === 'subscribe')
    return handleSubscribe(segments[1], res)

  if (method === 'POST' && segments.join('/') === 'signup') return handleSignup(req, res)

  if (method === 'POST' && segments.join('/') === '__reset') return handleReset(req, res)

  sendJson(res, 404, { success: false, error: `No mock route for ${method} ${path}` })
}

// ── Server ────────────────────────────────────────────────────────────────────────────
const server = createServer((req, res) => {
  route(req, res).catch((err) => {
    console.error('[mock] error handling request:', err)
    if (!res.headersSent) {
      sendJson(res, 500, { success: false, error: 'Internal mock server error' })
    }
  })
})

server.listen(PORT, () => {
  console.log(`[mock] Subscription-management mock server listening on http://localhost:${PORT}`)
  console.log(`[mock] Seeded ${state.plans.length} plans and ${state.courses.length} courses (subscription/video state is per session).`)
  console.log(
    `[mock] Tip: any activation code subscribes to plan "${ACTIVATION_PLAN_ID}" (codes starting with "INVALID" are rejected with 400).`,
  )
})