import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminProxy, readJsonBody } from '@/app/lib/adminBff'

/**
 * BFF: persist a dragged reorder of a course's videos.
 * `{ videoIds }` must be the full ordered list (the backend validates it is
 * an exact permutation). Proxied to PUT /admin/courses/:id/video-order.
 */

const VideoOrderBody = z.object({
  videoIds: z.array(z.string().uuid()).min(1).max(500),
})

const uuidSchema = z.string().uuid()

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid course ID' }, { status: 400 })
  }

  const body = await readJsonBody(req)
  const parsed = VideoOrderBody.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const result = await adminProxy('PUT', `/courses/${id}/video-order`, parsed.data)
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}