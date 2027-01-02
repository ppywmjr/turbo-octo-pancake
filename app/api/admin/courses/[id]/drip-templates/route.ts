import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminProxy } from '@/app/lib/adminBff'

/**
 * BFF: list a course's configured per-day drip email templates. Proxied to
 * GET /admin/courses/:id/drip-templates. Mutations live at
 * /api/admin/courses/[id]/drip-templates/[dayIndex].
 */

const uuidSchema = z.string().uuid()

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid course ID' }, { status: 400 })
  }

  const result = await adminProxy('GET', `/courses/${id}/drip-templates`)
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}