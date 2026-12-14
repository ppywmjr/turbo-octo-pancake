import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { serverFetch } from '@/app/lib/serverFetch'

/**
 * BFF route for the subscription reconciliation fallback.
 *
 * POST /api/me/subscriptions/sync  body: { session_id?: string }
 *
 * Forwards to the backend's POST /me/subscriptions/sync, which asks Stripe
 * what the signed-in user has paid for and grants any missing subscription
 * (idempotent). Called by the checkout success page so access is active
 * immediately, even if the Stripe webhook hasn't arrived or failed.
 */
export async function POST(req: NextRequest) {
  // Tolerate malformed or absent JSON: the sync still proceeds, just without
  // a Stripe session id. The null guard below is deliberately OUTSIDE the
  // catch: a body that parses to null must be filtered here, not via a
  // swallowed TypeError.
  let body: unknown
  try {
    body = await req.json()
  } catch {
    body = null
  }
  let sessionId: string | undefined
  if (body !== null) {
    const candidate = (body as { session_id?: unknown }).session_id
    if (typeof candidate === 'string') sessionId = candidate
  }

  const { getToken } = await auth()
  const token = await getToken()
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL
  if (!baseUrl) {
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
  }

  const url = new URL('/me/subscriptions/sync', baseUrl).toString()

  const res = await serverFetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(sessionId ? { session_id: sessionId } : {}),
  })

  const text = await res.text().catch(() => '')
  if (!res.ok) {
    console.error('[Subscription sync] backend error:', { status: res.status, body: text })
    return NextResponse.json({ error: 'Sync failed' }, { status: 502 })
  }

  return NextResponse.json({ success: true })
}