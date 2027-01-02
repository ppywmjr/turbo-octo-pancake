import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminFetch, readJsonBody, requireAdminSession, httpUrlSchema, emptyOrHttpUrlSchema } from '@/app/lib/adminBff'

/**
 * BFF: apply a course video draft in one call (no backend changes — this
 * orchestrates the existing /admin endpoints).
 *
 * The body is the COMPLETE desired state of the course's videos:
 *
 * - `videoIds`: the final ordered membership. Each entry is either an
 *   existing video's uuid or the tempId of an entry in `newVideos`.
 * - `newVideos`: videos to create (and attach) — deferred from the draft UI.
 * - `teaserVideoId`: final teaser (uuid or tempId), or null to clear.
 * - `updatedVideos`: field edits (title/url/thumbnail) on EXISTING videos —
 *   deferred from the draft UI's per-row Edit modal (see
 *   project-planning/admin-course-details/PLAN.md, D6).
 *
 * Sequence (fixed order, one admin-session check up front):
 * 1. create+attach new videos        POST /admin/courses/:id/videos {video}
 * 2. detach removed videos           DELETE .../videos/:videoId   (404 = done)
 * 3. attach added existing videos    POST .../videos {videoId}    (409 = done)
 * 3b. update edited video fields     PATCH /admin/videos/:id      (404 = done)
 * 4. reorder to the final order      PUT  .../video-order
 * 5. set/clear the teaser            PUT  .../teaser
 *
 * Steps 2-3 tolerate the "already done" responses so re-pressing Save after a
 * mid-sequence failure converges. Step 1 (creation) is NOT idempotent — a
 * retry after a failure in a later step can duplicate brand-new videos; the
 * failure response names the failed step so the UI can say so.
 */

const NewVideoSchema = z.object({
  tempId: z.string().uuid(),
  title: z.string().min(1).max(200),
  url: httpUrlSchema,
  thumbnail: emptyOrHttpUrlSchema.optional(),
})

const UpdatedVideoSchema = z
  .object({
    videoId: z.string().uuid(),
    title: z.string().min(1).max(200).optional(),
    url: httpUrlSchema.optional(),
    thumbnail: emptyOrHttpUrlSchema.optional(),
  })
  // No custom message: the handler answers with a generic 'Invalid input',
  // so a refine message here is never observable (same convention as the
  // videos/[id] BFF route).
  .refine(
    (d) => d.title !== undefined || d.url !== undefined || d.thumbnail !== undefined,
  )

const ApplyDraftBody = z.object({
  // min(1): an empty draft is rejected (mirrors the video-order rule and the
  // UI's "a course needs at least one video" message).
  videoIds: z.array(z.string().min(1)).min(1).max(500),
  newVideos: z.array(NewVideoSchema).max(100).optional(),
  teaserVideoId: z.string().min(1).nullable().optional(),
  updatedVideos: z.array(UpdatedVideoSchema).max(500).optional(),
})

function isUuid(value: string): boolean {
  // The pattern is deliberately inline: a module-level regex constant is not
  // attributed by per-test coverage analysis, which would leave its mutants
  // unkillable.
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: courseId } = await params
  if (!isUuid(courseId)) {
    return NextResponse.json({ error: 'Invalid course ID' }, { status: 400 })
  }

  const body = await readJsonBody(req)
  const parsed = ApplyDraftBody.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }
  const { videoIds, newVideos = [], teaserVideoId, updatedVideos = [] } = parsed.data

  // Cross-validate: every entry is a uuid or a known tempId, no duplicates,
  // tempIds all used, and the teaser is part of the final membership.
  const newMap = new Map(newVideos.map((v) => [v.tempId, v]))
  if (newMap.size !== newVideos.length) {
    return NextResponse.json({ error: 'Duplicate tempId in newVideos' }, { status: 400 })
  }

  // Each existing video may be edited at most once per draft.
  const updatedIdSet = new Set<string>()
  for (const entry of updatedVideos) {
    if (updatedIdSet.has(entry.videoId)) {
      return NextResponse.json({ error: 'Duplicate videoId in updatedVideos' }, { status: 400 })
    }
    updatedIdSet.add(entry.videoId)
  }
  const seen = new Set<string>()
  for (const entry of videoIds) {
    if (!isUuid(entry) && !newMap.has(entry)) {
      return NextResponse.json(
        { error: `videoIds entry "${entry}" is neither a video id nor a known tempId` },
        { status: 400 },
      )
    }
    if (seen.has(entry)) {
      return NextResponse.json({ error: `Duplicate entry "${entry}" in videoIds` }, { status: 400 })
    }
    seen.add(entry)
  }
  for (const tempId of newMap.keys()) {
    if (!seen.has(tempId)) {
      return NextResponse.json({ error: `newVideo "${tempId}" is not referenced by videoIds` }, { status: 400 })
    }
  }
  if (teaserVideoId && !seen.has(teaserVideoId)) {
    return NextResponse.json({ error: 'Teaser video must be part of the final video list' }, { status: 400 })
  }

  // One gate for the whole sequence.
  const session = await requireAdminSession()
  if (session.kind === 'error') {
    return NextResponse.json({ error: session.error }, { status: session.status })
  }
  const token = session.token

  const fail = (failedStep: string, status = 502, appliedSteps: string[] = []) =>
    NextResponse.json(
      { error: `Failed while applying the draft (step: ${failedStep})`, failedStep, appliedSteps },
      { status },
    )

  // Current membership — the diff basis for detach/attach.
  const currentRes = await adminFetch(token, 'GET', `/courses/${courseId}/videos?limit=500`)
  if (!currentRes.ok) {
    return fail('load_current', currentRes.status)
  }
  const currentJson = (await currentRes.json()) as { data?: Array<{ id: string }> }
  const currentIds = (currentJson.data ?? []).map((v) => v.id)

  // Edited videos must be part of the course: either already on it, or in
  // the final membership (attached in step 3, updated in step 3b).
  for (const entry of updatedVideos) {
    if (!currentIds.includes(entry.videoId) && !videoIds.includes(entry.videoId)) {
      return NextResponse.json(
        { error: `updatedVideos entry "${entry.videoId}" is not on this course` },
        { status: 400 },
      )
    }
  }

  const appliedSteps: string[] = []

  // 1. Create+attach new videos, in draft order. Membership in `newVideos`
  // wins over uuid-lookalike temp ids: an entry listed there is ALWAYS a
  // video to create, never an existing id.
  const idMap = new Map<string, string>() // tempId → real id
  const createdIds = new Set<string>()
  for (const entry of videoIds) {
    if (!newMap.has(entry)) continue
    const nv = newMap.get(entry)!
    const res = await adminFetch(token, 'POST', `/courses/${courseId}/videos`, {
      video: { title: nv.title, url: nv.url, thumbnail: nv.thumbnail },
    })
    if (!res.ok) {
      return fail('create_videos', res.status, appliedSteps)
    }
    const json = (await res.json()) as { data?: { id: string } }
    if (!json.data?.id) return fail('create_videos', 502, appliedSteps)
    idMap.set(entry, json.data.id)
    createdIds.add(json.data.id)
    appliedSteps.push('create_videos')
  }

  const finalIds = videoIds.map((entry) => (newMap.has(entry) ? idMap.get(entry)! : entry))

  // 2. Detach videos that left the draft. A 404 means it is already gone —
  //    treat as done so a retry converges.
  for (const currentId of currentIds) {
    if (finalIds.includes(currentId)) continue
    const res = await adminFetch(token, 'DELETE', `/courses/${courseId}/videos/${currentId}`)
    // 404 = already gone; tolerate so a retry converges. (204 is a success
    // status, so no explicit check is needed.)
    if (!res.ok && res.status !== 404) {
      return fail('detach_videos', res.status, appliedSteps)
    }
    appliedSteps.push('detach_videos')
  }

  // 3. Attach existing videos that joined the draft. A 409 means already on
  //    the course — treat as done.
  for (const finalId of finalIds) {
    if (createdIds.has(finalId) || currentIds.includes(finalId)) continue
    const res = await adminFetch(token, 'POST', `/courses/${courseId}/videos`, { videoId: finalId })
    if (!res.ok && res.status !== 409) {
      return fail('attach_videos', res.status, appliedSteps)
    }
    appliedSteps.push('attach_videos')
  }

  // 3b. Field edits on existing videos. A 404 means the video row is gone —
  //     tolerate it like the detach step so a retry converges.
  for (const entry of updatedVideos) {
    const res = await adminFetch(token, 'PATCH', `/videos/${entry.videoId}`, {
      title: entry.title,
      url: entry.url,
      thumbnail: entry.thumbnail,
    })
    if (!res.ok && res.status !== 404) {
      return fail('update_videos', res.status, appliedSteps)
    }
    appliedSteps.push('update_videos')
  }

  // 4. Reorder to the final sequence (also fixes positions of freshly
  //    attached/created videos, which were appended at the end).
  const orderRes = await adminFetch(token, 'PUT', `/courses/${courseId}/video-order`, {
    videoIds: finalIds,
  })
  if (!orderRes.ok) {
    return fail('reorder', orderRes.status, appliedSteps)
  }
  appliedSteps.push('reorder')

  // 5. Set/clear the teaser (temp ids mapped to their real ids).
  const finalTeaser = teaserVideoId
    ? newMap.has(teaserVideoId)
      ? idMap.get(teaserVideoId)!
      : teaserVideoId
    : null
  const teaserRes = await adminFetch(token, 'PUT', `/courses/${courseId}/teaser`, {
    videoId: finalTeaser,
  })
  if (!teaserRes.ok) {
    return fail('teaser', teaserRes.status, appliedSteps)
  }
  return NextResponse.json({
    success: true,
    data: {
      videoIds: finalIds,
      newVideoIdMap: Object.fromEntries(idMap),
      teaserVideoId: finalTeaser,
    },
  })
}