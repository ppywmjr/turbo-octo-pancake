import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminProxy, readJsonBody, httpUrlSchema } from '@/app/lib/adminBff'

/**
 * BFF: create a course (POST /admin/courses via adminProxy — the /admin alias
 * of the backend's POST /courses). Mirrors the backend CreateCourseBody,
 * including the unlisted-courses guard: an unlisted course must be published
 * (unlisted-courses PLAN, D6/D8).
 */

const CreateCourseBody = z
  .object({
    title: z.string().min(1).max(200),
    description: z.string().optional(),
    thumbnail: httpUrlSchema.optional(),
    sortOrder: z.number().int().min(0).optional(),
    isPublished: z.boolean().optional(),
    isFree: z.boolean().optional(),
    isUnlisted: z.boolean().optional(),
  })
  // No custom message: the handler answers with a generic 'Invalid input'
  // (same rationale as the [id] route's refine), so the message is never
  // observable.
  .refine((d) => !d.isUnlisted || d.isPublished === true)

export async function POST(req: NextRequest) {
  const body = await readJsonBody(req)
  const parsed = CreateCourseBody.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const result = await adminProxy('POST', '/courses', parsed.data)
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}