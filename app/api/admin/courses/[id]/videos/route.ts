import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminProxy, readJsonBody, httpUrlSchema, emptyOrHttpUrlSchema } from '@/app/lib/adminBff'

/**
 * BFF: add a video to a course. Accepts either `{ videoId }` (attach an
 * existing library video) or `{ video: { title, url, thumbnail? } }` (create
 * and attach in one call). Proxied to POST /admin/courses/:id/videos.
 */

const CreateVideoBody = z.object({
  title: z.string().min(1).max(200),
  url: httpUrlSchema,
  thumbnail: emptyOrHttpUrlSchema.optional(),
})

const AddCourseVideoBody = z
  .object({
    videoId: z.string().uuid().optional(),
    video: CreateVideoBody.optional(),
  })
  // No custom messages: the handler answers with a generic 'Invalid input',
  // so zod's message strings are never observable.
  .refine((d) => d.videoId !== undefined || d.video !== undefined)
  .refine((d) => !(d.videoId && d.video))

const uuidSchema = z.string().uuid()

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid course ID' }, { status: 400 })
  }

  const body = await readJsonBody(req)
  const parsed = AddCourseVideoBody.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const result = await adminProxy('POST', `/courses/${id}/videos`, parsed.data)
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}