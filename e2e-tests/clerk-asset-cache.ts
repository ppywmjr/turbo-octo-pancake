import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserContext, Page, Route } from '@playwright/test'

/**
 * Local HTTP cache for Clerk's IMMUTABLE STATIC ASSETS (clerk-js / clerk-ui
 * chunks, CSS, fonts served from `<instance>.clerk.accounts.dev/npm/@clerk/…`).
 *
 * Why: every page load in a signed-in (or sign-in-facing) test downloads
 * clerk-js's chunks from Clerk's CDN, and the Clerk DEV instance rate-limits
 * aggressively — the dominant e2e flake source is `ChunkLoadError: Loading
 * chunk N failed` mid-test. These assets are versioned and immutable (the URL
 * embeds the clerk-js version), so they are safe to record once and replay
 * from disk afterwards:
 *
 *  - first run (or after a Clerk version bump): cache MISS → the request goes
 *    to the network as usual and the response is stored under
 *    e2e-tests/.clerk-cache/ (gitignored);
 *  - later runs: cache HIT → served locally, no CDN round-trip, no rate limit.
 *
 * Deliberately NOT cached: Clerk's dynamic API calls (frontend-api `/v1/...`,
 * session sync, sign-in flows). Those must stay live so the browser-side
 * clerk-js and the Next.js server (which verifies the real `__session`
 * cookies against real Clerk keys and cannot be intercepted by Playwright
 * routes at all) always agree about who is signed in.
 *
 * Mock-mode only: real-backend runs keep talking to Clerk untouched (see
 * fixtures/index.ts). Fail-safe by design — any error in the cache layer
 * falls back to a plain network pass-through, so a corrupt cache can never
 * fail a test that would otherwise pass.
 */

const CACHE_DIR = join(__dirname, '.clerk-cache')

/**
 * Clerk static assets only: a Clerk instance/CDN host serving a versioned
 * npm-style asset path. Everything else (frontend-api JSON, telemetry,
 * handshake redirects) is left alone.
 */
function isClerkStaticAsset(url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  const isClerkHost =
    parsed.hostname.endsWith('.clerk.accounts.dev') ||
    parsed.hostname.endsWith('.clerk.com') ||
    parsed.hostname.endsWith('.clerk.link')
  if (!isClerkHost) return false
  return parsed.pathname.includes('/npm/@clerk/')
}

function cacheFileFor(url: string): string {
  const hash = createHash('sha256').update(url).digest('hex').slice(0, 32)
  return join(CACHE_DIR, `${hash}.json`)
}

interface CacheEntry {
  url: string
  contentType: string
  bodyBase64: string
}

function readCache(file: string): CacheEntry | null {
  try {
    if (!existsSync(file)) return null
    const entry = JSON.parse(readFileSync(file, 'utf8')) as CacheEntry
    return entry.bodyBase64 ? entry : null
  } catch {
    return null
  }
}

function writeCache(file: string, entry: CacheEntry): void {
  try {
    mkdirSync(CACHE_DIR, { recursive: true })
    // Atomic write: concurrent workers can't observe a half-written file.
    const tmp = `${file}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(entry))
    renameSync(tmp, file)
  } catch {
    // A failed cache write only costs a future network fetch.
  }
}

async function handleClerkAsset(route: Route): Promise<void> {
  const url = route.request().url()
  const cached = readCache(cacheFileFor(url))
  if (cached) {
    await route.fulfill({
      status: 200,
      contentType: cached.contentType,
      // clerk-js loads its chunks cross-origin; the CDN's permissive CORS
      // header must be replayed or the script load fails with a
      // ChunkLoadError even though the body is served.
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: Buffer.from(cached.bodyBase64, 'base64'),
    })
    return
  }

  // Miss: fetch for real, then store immutable 200s (scripts/styles/fonts).
  let response
  try {
    response = await route.fetch()
  } catch {
    await route.abort().catch(() => undefined)
    return
  }
  const contentType = response.headers()['content-type'] ?? ''
  const isImmutableAsset =
    response.status() === 200 &&
    /javascript|ecmascript|css|font|woff/i.test(contentType)
  if (isImmutableAsset) {
    writeCache(cacheFileFor(url), {
      url,
      contentType,
      bodyBase64: (await response.body()).toString('base64'),
    })
  }
  await route.fulfill({ response })
}

/**
 * Serve Clerk's static assets from the local cache for every subsequent
 * request on this page/context (install BEFORE the first navigation).
 */
export async function installClerkAssetCache(
  target: Page | BrowserContext,
): Promise<void> {
  await target.route((url) => isClerkStaticAsset(url.toString()), (route) =>
    handleClerkAsset(route).catch(() => route.fallback().catch(() => undefined)),
  )
}