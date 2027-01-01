import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminProxy } from '@/app/lib/adminBff'

/** BFF: detach a video from a course (DELETE /admin/courses/:id/videos/:videoId). */

const uuidSchema = z.string().uuid()

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; videoId: string }> },
) {
  const { id, videoId } = await params
  if (!uuidSchema.safeParse(id).success || !uuidSchema.safeParse(videoId).success) {
    return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
  }

  const result = await adminProxy('DELETE', `/courses/${id}/videos/${videoId}`)
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  if (result.response.status === 204) {
    return new NextResponse(null, { status: 204 })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}