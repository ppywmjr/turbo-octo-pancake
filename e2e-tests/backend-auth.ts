import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Auth headers for tests that call the subscription backend directly.
 *
 * The real backend guards every route (except the Stripe webhook) with the
 * `x-internal-api-key` middleware; the front end's dev server sends this key
 * from its .env.development, and the mock server ignores it entirely. Tests
 * that bypass the front end need the same key — resolved from the process
 * environment first, then parsed from the front end's .env.development (the
 * file Playwright's dev-server webServer loads), so plain `pnpm e2e` and
 * `pnpm e2e:real` runs need no extra shell setup.
 */
export function backendAuthHeaders(): Record<string, string> {
  const fromEnv = process.env.INTERNAL_API_SECRET
  if (fromEnv) {
    return { 'x-internal-api-key': fromEnv }
  }
  const envFile = join(process.cwd(), '.env.development')
  if (!existsSync(envFile)) return {}
  const match = /^INTERNAL_API_SECRET=(.*)$/m.exec(readFileSync(envFile, 'utf8'))
  if (!match) return {}
  return { 'x-internal-api-key': match[1].trim().replace(/^["']|["']$/g, '') }
}