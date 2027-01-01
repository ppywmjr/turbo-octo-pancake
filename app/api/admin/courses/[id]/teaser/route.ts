import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminProxy, readJsonBody } from '@/app/lib/adminBff'

/**
 * BFF: set or clear a course's teaser video. `{ videoId }` sets it (the video
 * must belong to the course); `{ videoId: null }` clears it. Proxied to
 * PUT /admin/courses/:id/teaser.
 */

const TeaserBody = z.object({
  videoId: z.string().uuid().nullable(),
})

const uuidSchema = z.string().uuid()

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid course ID' }, { status: 400 })
  }

  const body = await readJsonBody(req)
  const parsed = TeaserBody.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const result = await adminProxy('PUT', `/courses/${id}/teaser`, parsed.data)
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}