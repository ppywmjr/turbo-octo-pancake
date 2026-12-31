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
 * Subscriptions and video progress are keyed by the Clerk session id, so each
 * signed-in session (e.g. each e2e device run) is isolated from the others —
 * no shared-state collisions between parallel runs.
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

/** A course as returned by the API: course fields + its linked active plans. */
interface CourseWithPlans extends Course {
  plans: PlanSummary[]
}

// ── In-memory state (deep-cloned from seed so restarts reset it) ─────────────
const state: {
  plans: Plan[]
  courses: Course[]
  planLinks: { planId: string; courseId: string }[]
  /** Plan subscriptions per Clerk session id. */
  subscribedPlansBySession: Map<string, string[]>
  videosBySession: Map<string, Record<string, Video[]>>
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

/** A course with its commercial info attached. */
function courseWithPlans(course: Course): CourseWithPlans {
  return { ...course, plans: plansForCourse(course.id) }
}

/** The catalog sorted by sortOrder (the order courses are published). */
function catalogSorted(): Course[] {
  return [...state.courses].sort((a, b) => a.sortOrder - b.sortOrder)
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
  const all = catalogSorted().map(courseWithPlans)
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
  if (!course) {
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
 * Public syllabus (no auth): serves the static seed. Only titles matter for
 * the locked preview on the course detail page; progress is per-session and
 * never exposed here.
 */
function handlePublicSyllabus(courseId: string, res: ServerResponse) {
  const videos = seedVideos[courseId] ?? []
  sendJson(res, 200, { success: true, data: videos })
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
  const isFreeCourse = state.planLinks.some(
    (link) =>
      link.courseId === courseId &&
      state.plans.some((p) => p.id === link.planId && p.isFree),
  )
  if (!isFreeCourse) {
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

/**
 * Dev convenience: clear per-session state (subscriptions + video progress).
 * Accepts an optional `{ sessionId }` JSON body to clear a single Clerk
 * session's state (used by the e2e fixtures when several tests share one
 * worker-level sign-in); without it, every session is cleared — the same
 * semantics as a server restart.
 */
async function handleReset(req: IncomingMessage, res: ServerResponse) {
  const body = await readBody(req)
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId : undefined
  if (sessionId) {
    state.subscribedPlansBySession.delete(sessionId)
    state.videosBySession.delete(sessionId)
  } else {
    state.subscribedPlansBySession.clear()
    state.videosBySession.clear()
  }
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