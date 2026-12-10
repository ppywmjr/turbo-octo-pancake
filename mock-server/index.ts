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
 * fresh `pnpm mock`. Course subscriptions and video progress are keyed by the
 * Clerk session id, so each signed-in session (e.g. each e2e device run) is
 * isolated from the others — no shared-state collisions between parallel runs.
 *
 * This is intentionally dependency-free (node:http only) and accepts any request
 * without validating the Clerk Bearer token / internal API key — it's a local
 * dev stub, not a security boundary. The one exception: the /me/ video routes
 * enforce the subscription check and respond 401 when the session has no
 * course, mirroring the backend's access control so the unauthorized-access
 * e2e journey can exercise the app's redirect-to-error flow.
 */

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import {
  courses as seedCourses,
  plans as seedPlans,
  videosByCourse as seedVideos,
  type Course,
  type Plan,
  type Video,
} from './data.ts'

const PORT = Number(process.env.MOCK_PORT ?? 3011)
/** Plan that any activation code subscribes to (local-dev simplification). */
const ACTIVATION_PLAN_ID = 'plan-flutter'

// ── In-memory state (deep-cloned from seed so restarts reset it) ─────────────
const state: {
  plans: Plan[]
  courses: Course[]
  coursesBySession: Map<string, Course[]>
  videosBySession: Map<string, Record<string, Video[]>>
} = {
  plans: structuredClone(seedPlans),
  // The course catalog (id -> title/description), used by GET /courses/[id].
  courses: structuredClone(seedCourses),
  // Course subscriptions are keyed by the Clerk session id so each signed-in
  // session (e.g. each e2e device run) is isolated from the others. A fresh
  // browser signs in with a fresh session, so it always starts with no courses
  // — no shared-state collisions between parallel runs.
  coursesBySession: new Map(),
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

/** The caller's courses (per session; created on first access). */
function getCourses(req: IncomingMessage): Course[] {
  const sessionId = getSessionId(req)
  let courses = state.coursesBySession.get(sessionId)
  if (!courses) {
    courses = []
    state.coursesBySession.set(sessionId, courses)
  }
  return courses
}

/**
 * Access check for the /me/ video routes: the session must have a
 * subscription to the course, mirroring the real backend's access control.
 * The unauthorized-access journey (wireframe/user-journeys/
 * error-unauthorized-access.html) models the denial as a 401, which is what
 * the app's BFF redirects on (see app/courses/[id]/videos/page.tsx).
 */
function requireCourseAccess(req: IncomingMessage, courseId: string, res: ServerResponse): boolean {
  const courses = getCourses(req)
  if (!courses.some((c) => c.id === courseId)) {
    sendJson(res, 401, { success: false, error: 'Unauthorized' })
    return false
  }
  return true
}

/**
 * The caller's videos (per session; seeded on first access). Each session
 * gets its own deep clone of the seed, so progress updates from one session
 * (e.g. one e2e device run) never affect another — the same isolation as
 * coursesBySession.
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

function handleMyCourses(req: IncomingMessage, url: URL, res: ServerResponse) {
  const limit = Number(url.searchParams.get('limit') ?? 20) || 20
  const offset = Number(url.searchParams.get('offset') ?? 0) || 0
  const courses = getCourses(req)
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

  const targetPlan = state.plans.find((p) => p.id === ACTIVATION_PLAN_ID) ?? state.plans[0]
  if (!targetPlan) {
    return sendJson(res, 404, { success: false, error: 'No plan available to activate' })
  }

  const courses = getCourses(req)
  if (courses.some((c) => c.id === targetPlan.id)) {
    return sendJson(res, 409, {
      success: false,
      error: 'You already have a subscription to this plan',
    })
  }

  courses.push({
    id: targetPlan.id,
    title: targetPlan.name,
    description: targetPlan.description,
    thumbnail: targetPlan.thumbnail,
    sortOrder: courses.length,
  })

  sendJson(res, 201, { success: true })
}

function handleCourse(courseId: string, res: ServerResponse) {
  const course = state.courses.find((c) => c.id === courseId)
  if (!course) {
    return sendJson(res, 404, { success: false, error: 'Course not found' })
  }
  sendJson(res, 200, { success: true, data: course })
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

/** Dev convenience: clear all per-session state (courses + video progress). */
function handleReset(res: ServerResponse) {
  state.coursesBySession.clear()
  state.videosBySession.clear()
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
  if (method === 'GET' && segments.join('/') === 'me/courses') return handleMyCourses(req, url, res)
  if (method === 'POST' && segments.join('/') === 'me/subscriptions')
    return handleSubscriptions(req, res)

  if (method === 'GET' && segments.length === 2 && segments[0] === 'courses')
    return handleCourse(segments[1], res)

  // Public syllabus endpoint (no auth) — used by the course detail page to
  // show a locked syllabus preview to users who are not enrolled.
  if (method === 'GET' && segments.length === 3 && segments[0] === 'courses' && segments[2] === 'videos')
    return handlePublicSyllabus(segments[1], res)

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

  if (method === 'POST' && segments.join('/') === '__reset') return handleReset(res)

  sendJson(res, 404, { success: false, error: `No mock route for ${method} ${path}` })
}

// ── Server ────────────────────────────────────────────────────────────────────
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
  console.log(`[mock] Seeded ${state.plans.length} plans (course + video state is per session).`)
  console.log(
    `[mock] Tip: any activation code subscribes to plan "${ACTIVATION_PLAN_ID}" (codes starting with "INVALID" are rejected with 400).`,
  )
})