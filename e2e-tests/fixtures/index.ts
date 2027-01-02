import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { test as base, expect, type Cookie, type Page } from '@playwright/test'
import { ClerkSignInIframe } from '../pages/clerk-sign-in-iframe'
import { installClerkAssetCache } from '../clerk-asset-cache'

/**
 * Clerk "Test mode" credentials for the signed-in e2e journeys.
 *
 * Clerk Test mode (dashboard → Test mode) means no verification email/SMS is
 * ever sent, and any verification step — including the "new device" sign-in
 * check — is completed with the fixed test code below. This makes sign-in
 * deterministic and repeatable on every device without depending on any Clerk
 * dashboard security setting.
 *
 * The user is created once via the Clerk API; the `+clerk_test` subaddress is
 * what marks the address as a test email. (See the e2e setup notes in
 * e2e-tests/tests/activate-a-course.spec.ts.) The real-backend e2e seed
 * (reimagined-garbanzo/scripts/e2e/start-server.ts) looks this user up via
 * the Clerk API to seed its video progress, so the same email must exist in both.
 */
export const TEST_EMAIL = 'e2e-activate-course+clerk_test@example.com'
export const TEST_PASSWORD = 'Sup3r-Secret-Pass-2026!'
export const TEST_VERIFICATION_CODE = '424242'

/**
 * True when running against the real backend (`pnpm e2e:real`, which sets
 * E2E_BACKEND=real). The mock server isolates state per Clerk session (every
 * browser context starts fresh), while the real backend keys state per Clerk
 * user — and every journey signs in as the same test user. In real mode the
 * tests therefore run serially and `resetBackendState` restores the user's
 * seeded DB state before every test, reproducing the mock's fresh-session
 * semantics so the same specs pass against either backend.
 */
export const REAL_BACKEND = process.env.E2E_BACKEND === 'real'

/** The app under test (same as the config's baseURL). */
const APP_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3010'
/** The mock subscription server (same as `pnpm mock`). */
const MOCK_URL = process.env.MOCK_SERVER_URL ?? 'http://localhost:3011'

/** The backend repo (sibling checkout), for the reset script in real mode. */
const BACKEND_DIR = resolve(process.env.E2E_BACKEND_DIR ?? '../reimagined-garbanzo')

function resetRealBackendState(): void {
  if (!REAL_BACKEND) return
  execFileSync('node', [join(BACKEND_DIR, 'scripts', 'e2e', 'reset-state.mjs')], {
    cwd: BACKEND_DIR,
    stdio: 'pipe',
  })
}

/**
 * Extract the Clerk session id (`sid` claim) from a Clerk session token.
 * The mock server keys subscriptions/progress by `sid`, so the fixtures need
 * it to reset exactly this session's state between tests.
 */
function decodeSessionId(token: string | undefined): string | undefined {
  if (!token) return undefined
  const payload = token.split('.')[1]
  if (!payload) return undefined
  try {
    const claims = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as { sid?: string }
    return claims.sid
  } catch {
    return undefined
  }
}

/**
 * Clear one Clerk session's mock-server state (subscriptions + video
 * progress), giving each test the same clean slate a brand-new browser
 * context would have. Falls back to clearing every session if the session
 * id could not be determined (single-worker runs only, in practice).
 */
async function resetMockSession(sessionId: string | undefined): Promise<void> {
  await fetch(`${MOCK_URL}/__reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sessionId ? { sessionId } : {}),
  })
}

type LoggedInSession = {
  /** Clerk session cookies captured after the one-time worker sign-in. */
  cookies: Cookie[]
  /** The Clerk session id (`sid`) those cookies belong to, when decodable. */
  sessionId: string | undefined
}

/**
 * In-page script that silences ALL audio — used on WebKit, whose headless
 * backend has no equivalent of Chromium's `--mute-audio` launch flag (see
 * playwright.config.ts). Self-contained: Playwright serialises the function
 * source into the page, so it must not close over anything.
 *
 * Covers:
 *  - `HTMLMediaElement.play()` (including detached `new Audio()`);
 *  - autoplay and native controls, which bypass `play()`;
 *  - Web Audio: speaker output routed through a zero-gain node.
 */
function muteAudioOnWebKit(): void {
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
    this.muted = true
    return play.call(this)
  }

  // Autoplay and native controls, which bypass play().
  document.addEventListener(
    'play',
    (e) => {
      if (e.target instanceof HTMLMediaElement) e.target.muted = true
    },
    true,
  )

  // Web Audio: route speaker output through a zero-gain node.
  // (Note: the guard checks AudioContext — window.AudioNode does not exist.)
  if (!window.AudioContext) return
  const connect = AudioNode.prototype.connect as unknown as (
    this: AudioNode,
    target: AudioNode | AudioParam,
    ...rest: number[]
  ) => AudioNode
  const silencers = new WeakMap<BaseAudioContext, GainNode>()
  AudioNode.prototype.connect = function (
    this: AudioNode,
    target: AudioNode | AudioParam,
    ...rest: number[]
  ) {
    if (
      target instanceof AudioDestinationNode &&
      target.context instanceof AudioContext
    ) {
      let gain = silencers.get(target.context)
      if (!gain) {
        gain = target.context.createGain()
        gain.gain.value = 0
        connect.call(gain, target)
        silencers.set(target.context, gain)
      }
      connect.call(this, gain)
      return target
    }
    return connect.call(this, target, ...rest)
  } as unknown as typeof AudioNode.prototype.connect
}

type SignedInFixtures = {
  /** A page already signed in as the Clerk test user (lands on the home page). */
  signedInPage: Page
  /**
   * Auto-fixture: restores the e2e user's seeded backend state before every
   * test in real-backend mode (no-op in mock mode — see resetRealBackendState).
   */
  resetBackendState: void
  /**
   * Auto-fixture: serves Clerk's immutable static assets (clerk-js chunks,
   * CSS, fonts) from a local cache — mock mode only. Kills the dominant
   * ChunkLoadError flake class (Clerk DEV CDN rate limiting) without touching
   * Clerk's dynamic API calls; see clerk-asset-cache.ts.
   */
  clerkAssetCache: void
}

/**
 * Worker-scoped: the Clerk sign-in is completed ONCE per worker and the
 * resulting session (cookies) is reused by every signed-in test. This keeps
 * the slow, CDN-dependent Clerk UI flow out of individual tests.
 */
type SignedInWorkerFixtures = {
  loggedInSession: LoggedInSession
  /**
   * Worker-scoped: the WebKit audio-mute init script, resolved once per
   * worker (the browser engine never changes within a worker). Null on other
   * engines. Applied to every logged-in context by `loggedInSession` and
   * `signedInPage` — init scripts are per-context, so the worker fixture can
   * only provide the script; wiring it in happens where contexts are made.
   */
  muteWebKitAudio: (() => void) | null
}

export const test = base.extend<SignedInFixtures, SignedInWorkerFixtures>({
  // Auto-fixture: in real-backend mode, restore the e2e user's seeded state
  // (no subscriptions; seeded video progress) before every test — the same
  // starting point a fresh mock-server session gives in mock mode. No-op
  // otherwise. `signedInPage` depends on it explicitly so the reset always
  // happens before the page is prepared.
  resetBackendState: [
    async ({}, use) => {
      resetRealBackendState()
      await use()
    },
    { auto: true, scope: 'test' },
  ],

  // Auto-fixture: cache Clerk's static assets locally (mock mode only) so page
  // loads don't hammer the DEV instance's CDN. The `page` dependency installs
  // the routes before the test body runs; `signedInPage` lists this fixture
  // explicitly so the cache is guaranteed to be up before its navigation.
  clerkAssetCache: [
    async ({ page }, use) => {
      if (!REAL_BACKEND) await installClerkAssetCache(page)
      await use()
    },
    { auto: true, scope: 'test' },
  ],

  // Resolved once per worker: the mute script on WebKit, null elsewhere.
  muteWebKitAudio: [
    async ({ browserName }, use) => {
      await use(browserName === 'webkit' ? muteAudioOnWebKit : null)
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: complete the Clerk Test-mode sign-in once per worker in a
  // throwaway context, capture the session cookies, then discard the context.
  // Every signed-in test replays these cookies into its own fresh context —
  // signed in instantly, with per-test isolation preserved.
  loggedInSession: [
    async ({ browser, muteWebKitAudio }, use) => {
    const context = await browser.newContext()
    // Mock mode: the one-time sign-in also loads Clerk's UI from the CDN —
    // serve its static assets from the local cache there too.
    if (!REAL_BACKEND) await installClerkAssetCache(context)
    const page = await context.newPage()

    // Pre-accept cookies so the consent modal doesn't block the sign-in flow.
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent_given', 'true')
    })

    if (muteWebKitAudio) await page.addInitScript(muteWebKitAudio)

    await page.goto(APP_URL)
    // The home hero's sign-in control (a Clerk SignInButton around a text
    // link). It runs the full-page Clerk sign-in flow that ClerkSignInIframe
    // drives — there is no standalone "Sign in" button any more.
    await page.getByTestId('home-sign-in').click()
    await new ClerkSignInIframe(page).signIn(TEST_EMAIL, TEST_PASSWORD, TEST_VERIFICATION_CODE)

    const cookies = await context.cookies()
    const sessionToken = cookies.find((c) => c.name === '__session')?.value
    await context.close()

    await use({ cookies, sessionId: decodeSessionId(sessionToken) })
    },
    { scope: 'worker' },
  ],

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- destructured only to order the reset and the Clerk asset cache before the page is prepared
  signedInPage: async ({ page, resetBackendState, clerkAssetCache, loggedInSession, muteWebKitAudio }, use) => {
    // Mock mode: clear this worker session's backend state so every test
    // starts from the same clean slate a fresh context used to give.
    if (!REAL_BACKEND) {
      await resetMockSession(loggedInSession.sessionId)
    }

    // Replay the worker's Clerk session into this test's fresh context.
    await page.context().addCookies(loggedInSession.cookies)

    // Pre-accept cookies so the consent modal (an orthogonal concern) doesn't
    // block the journey under test. Each test still gets a fresh context with
    // empty localStorage, so this runs before every navigation.
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent_given', 'true')
    })

    // Silence audio on WebKit (no --mute-audio flag exists for it).
    if (muteWebKitAudio) await page.addInitScript(muteWebKitAudio)

    // Land on the home page, already signed in.
    await page.goto(APP_URL)

    // Clerk bootstraps asynchronously: the replayed cookies only become an
    // active session once clerk-js has hydrated it. Handing the page over
    // before that finishes lets a fast test navigate to an auth-guarded page
    // while the app still sees "signed out" (most likely under CDN slowness).
    // Wait until the signed-in header proves the session is live.
    //
    // The Clerk DEV instance rate-limits aggressively and page loads can die
    // with a ChunkLoadError before clerk-js boots — a plain 30s wait would
    // burn the whole test on one CDN blip. Reload and retry first; a fresh
    // load usually hydrates fine.
    const userMenu = page.getByRole('button', { name: 'Open user menu' })
    let sessionLive = false
    for (let attempt = 0; attempt < 3 && !sessionLive; attempt += 1) {
      try {
        await userMenu.waitFor({ state: 'visible', timeout: 15_000 })
        sessionLive = true
      } catch {
        await page.reload()
      }
    }
    if (!sessionLive) {
      // Last attempt fails with the original, descriptive timeout error.
      await userMenu.waitFor({ state: 'visible', timeout: 15_000 })
    }

    // eslint-disable-next-line react-hooks/rules-of-hooks -- Playwright fixture `use`, not a React hook
    await use(page)
  },
})

export { expect }