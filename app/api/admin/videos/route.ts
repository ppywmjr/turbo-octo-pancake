import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { adminProxy, readJsonBody, httpUrlSchema, emptyOrHttpUrlSchema } from '@/app/lib/adminBff'

/**
 * BFF: video library. GET proxies the admin search (query params pass
 * through); POST creates a standalone library video. Both sit behind the
 * shared adminProxy check (Clerk session + super-admin re-check) before the
 * backend's own requireAdmin gate.
 */

const CreateVideoBody = z.object({
  title: z.string().min(1).max(200),
  url: httpUrlSchema,
  thumbnail: emptyOrHttpUrlSchema.optional(),
})

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl
  const forwarded = new URLSearchParams()
  for (const key of ['search', 'detached', 'limit', 'offset']) {
    const value = searchParams.get(key)
    if (value !== null) forwarded.set(key, value)
  }
  const query = forwarded.toString()

  const result = await adminProxy('GET', `/videos${query ? `?${query}` : ''}`)
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  return new NextResponse(result.response.body, {
    status: result.response.status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export async function POST(req: NextRequest) {
  const body = await readJsonBody(req)
  const parsed = CreateVideoBody.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const result = await adminProxy('POST', '/videos', parsed.data)
  if (result.kind === 'error') {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
  const data = await result.response.json()
  return NextResponse.json(data, { status: result.response.status })
}