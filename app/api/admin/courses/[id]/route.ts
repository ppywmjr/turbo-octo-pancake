import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminProxy, readJsonBody, httpUrlSchema } from '@/app/lib/adminBff'

/**
 * BFF: update a course's details (PATCH /admin/courses/:id via adminProxy).
 *
 * The whitelist is deliberately the D2 field set from
 * project-planning/admin-course-details/PLAN.md — teaserVideoId is NOT
 * proxied here (the video manager owns the teaser via its own endpoint),
 * so a crafted request cannot smuggle it through this route.
 */

const PatchCourseDetailsBody = z
  .object({
    title: z.string().min(1).max(200).optional(),
    description: z.string().optional(),
    thumbnail: httpUrlSchema.optional(),
    sortOrder: z.number().int().min(0).optional(),
    isPublished: z.boolean().optional(),
    isFree: z.boolean().optional(),
    isUnlisted: z.boolean().optional(),
  })
  // No custom message: the handler answers with a generic 'Invalid input',
  // so the refine message is never observable.
  .refine(
    (d) =>
      d.title !== undefined ||
      d.description !== undefined ||
      d.thumbnail !== undefined ||
      d.sortOrder !== undefined ||
      d.isPublished !== undefined ||
      d.isFree !== undefined ||
      d.isUnlisted !== undefined,
  )

const uuidSchema = z.string().uuid()

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid course ID' }, { status: 400 })
  }

  const body = await readJsonBody(req)
  const parsed = PatchCourseDetailsBody.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const result = await adminProxy('PATCH', `/courses/${id}`, parsed.data)
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}