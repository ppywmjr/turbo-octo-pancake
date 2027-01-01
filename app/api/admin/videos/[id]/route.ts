import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminProxy, readJsonBody, httpUrlSchema, emptyOrHttpUrlSchema } from '@/app/lib/adminBff'

/** BFF: update a library video (PATCH /admin/videos/:id via adminProxy). */

const PatchVideoBody = z
  .object({
    title: z.string().min(1).max(200).optional(),
    url: httpUrlSchema.optional(),
    thumbnail: emptyOrHttpUrlSchema.optional(),
  })
  // No custom message: the handler answers with a generic 'Invalid input',
  // so the refine message is never observable.
  .refine((d) => d.title !== undefined || d.url !== undefined || d.thumbnail !== undefined)

const uuidSchema = z.string().uuid()

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid video ID' }, { status: 400 })
  }

  const body = await readJsonBody(req)
  const parsed = PatchVideoBody.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const result = await adminProxy('PATCH', `/videos/${id}`, parsed.data)
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}