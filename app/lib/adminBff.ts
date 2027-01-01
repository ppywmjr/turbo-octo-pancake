import 'server-only'

import { z } from 'zod'
import { auth } from '@clerk/nextjs/server'
import { serverFetch } from '@/app/lib/serverFetch'

/**
 * BFF helpers for the /api/admin/** route handlers.
 *
 * `adminProxy` (single calls) and the `requireAdminSession` + `adminFetch`
 * pair (multi-call sequences, e.g. apply-draft) share the same gate:
 *
 * 1. a Clerk session token is required (401 without one),
 * 2. the caller's super-admin flag is re-checked via GET /me (403 when the
 *    caller is not an admin — UX-level defence in depth; the backend /admin
 *    routes enforce the same flag independently via requireAdmin),
 * 3. requests carry the caller's bearer token plus the internal API key
 *    (added by serverFetch), so the backend always sees the real user.
 */

/** Fetches the caller's profile from the backend; null when unavailable.
 *  Only called from requireAdminSession, which has already verified that
 *  SUBSCRIPTION_MANAGEMENT_URL is set. */
async function fetchProfile(token: string): Promise<{ superAdmin?: boolean } | null> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL!
  try {
    const res = await serverFetch(new URL('/me', baseUrl).toString(), {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
    if (!res.ok) return null
    const json = (await res.json()) as { data?: { superAdmin?: boolean }; superAdmin?: boolean }
    return json.data ?? json
  } catch {
    return null
  }
}

export type AdminSessionResult =
  | { kind: 'ok'; token: string }
  | { kind: 'error'; status: number; error: string }

/**
 * The admin gate on its own: token + super-admin check, once. Sequences that
 * make several backend calls (apply-draft) use this so the check happens a
 * single time, then call `adminFetch` per step with the returned token.
 */
export async function requireAdminSession(): Promise<AdminSessionResult> {
  const { getToken } = await auth()
  const token = await getToken()
  if (!token) {
    return { kind: 'error', status: 401, error: 'Unauthorized' }
  }

  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL
  if (!baseUrl) {
    return { kind: 'error', status: 503, error: 'Service unavailable' }
  }

  // Defence in depth: the backend re-checks super-admin on every /admin
  // route; this keeps non-admins from even reaching the proxy and gives the
  // UI a clean 403 to render.
  const profile = await fetchProfile(token)
  if (!profile?.superAdmin) {
    return { kind: 'error', status: 403, error: 'Forbidden' }
  }

  return { kind: 'ok', token }
}

/**
 * Proxies `method /admin/path` to the backend with an already-validated
 * session token. Only call this after `requireAdminSession` succeeded.
 */
export async function adminFetch(
  token: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<Response> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL!
  const url = new URL(`/admin${path}`, baseUrl).toString()
  return serverFetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    // JSON.stringify(undefined) is natively undefined, so GET-style calls
    // with no body need no special case.
    body: JSON.stringify(body),
    cache: 'no-store',
  })
}

/**
 * Reads a request body as JSON, returning null for malformed/absent bodies.
 * Shared by the admin route handlers so the malformed-body path lives in one
 * place (callers let zod reject null with the generic 'Invalid input').
 */
export async function readJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    return null
  }
}

/**
 * http(s) URL check shared by the admin BFF schemas. The client (NewVideoForm)
 * applies the same rule, but the BFF is reachable directly — this is where it
 * is enforced, because a stored javascript:/data: URL would later be rendered
 * in admin views.
 */
function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

/** Required http(s) URL, 1–2000 characters. */
export const httpUrlSchema = z
  .string()
  .min(1)
  .max(2000)
  .refine(isHttpUrl, { message: 'must be an http(s) URL' })

/** Same, but '' is allowed for an absent value (e.g. no thumbnail). */
export const emptyOrHttpUrlSchema = z
  .string()
  .max(2000)
  .refine((v) => v === '' || isHttpUrl(v), { message: 'must be an http(s) URL' })

export type AdminProxyResult =
  | { kind: 'error'; status: number; error: string }
  | { kind: 'proxied'; response: Response }

/**
 * Runs the admin check and proxies `method /admin/path` to the backend.
 * Returns either a ready-to-send error descriptor or the backend Response.
 */
export async function adminProxy(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<AdminProxyResult> {
  const session = await requireAdminSession()
  if (session.kind === 'error') {
    return { kind: 'error', status: session.status, error: session.error }
  }
  const response = await adminFetch(session.token, method, path, body)
  return { kind: 'proxied', response }
}