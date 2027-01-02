import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminProxy, readJsonBody } from '@/app/lib/adminBff'

/**
 * BFF: set or clear one day's drip email template for a course.
 * PUT `{ resendTemplateId }` upserts the day's Resend template id; DELETE
 * removes it (the day falls back to the inline release email). Proxied to
 * PUT/DELETE /admin/courses/:id/drip-templates/:dayIndex.
 */

const uuidSchema = z.string().uuid()
const dayIndexSchema = z.coerce.number().int().min(0)
const SetTemplateBody = z.object({
  resendTemplateId: z.string().trim().min(1).max(200),
})

type Params = { params: Promise<{ id: string; dayIndex: string }> }

export async function PUT(req: NextRequest, { params }: Params) {
  const { id, dayIndex } = await params
  if (!uuidSchema.safeParse(id).success || !dayIndexSchema.safeParse(dayIndex).success) {
    return NextResponse.json({ error: 'Invalid course ID or day' }, { status: 400 })
  }

  const body = await readJsonBody(req)
  const parsed = SetTemplateBody.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const result = await adminProxy(
    'PUT',
    `/courses/${id}/drip-templates/${dayIndexSchema.parse(dayIndex)}`,
    parsed.data,
  )
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id, dayIndex } = await params
  if (!uuidSchema.safeParse(id).success || !dayIndexSchema.safeParse(dayIndex).success) {
    return NextResponse.json({ error: 'Invalid course ID or day' }, { status: 400 })
  }

  const result = await adminProxy(
    'DELETE',
    `/courses/${id}/drip-templates/${dayIndexSchema.parse(dayIndex)}`,
  )
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  if (result.response.status === 204) {
    return new NextResponse(null, { status: 204 })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}