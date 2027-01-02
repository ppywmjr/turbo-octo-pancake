import { NextResponse } from 'next/server'
import { requireAdminSession } from '@/app/lib/adminBff'
import { serverFetch } from '@/app/lib/serverFetch'

/**
 * BFF: trigger one drip-release email pass on the backend — the same run the
 * GitHub Actions schedule performs twice daily (POST /internal/drip/emails).
 * The backend pass is idempotent, so a manual trigger is safe.
 *
 * The internal endpoint is machine-to-machine: it authenticates with the
 * internal API key (added by serverFetch), not the Clerk token. The admin
 * gate (session + super-admin) still runs here first, so only admins can
 * trigger it from the UI.
 */
export async function POST() {
  const session = await requireAdminSession()
  if (session.kind === 'error') {
    return NextResponse.json({ error: session.error }, { status: session.status })
  }

  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL!
  const res = await serverFetch(new URL('/internal/drip/emails', baseUrl).toString(), {
    method: 'POST',
    headers: { Accept: 'application/json' },
  })

  const data = await res.json().catch(() => null)
  if (!data) {
    return NextResponse.json(
      { error: `Drip email run failed (${res.status})` },
      { status: res.status >= 400 ? res.status : 502 },
    )
  }
  return NextResponse.json(data, { status: res.status })
}