'use client'

import { SignInButton } from '@clerk/nextjs'
import ButtonLink from '@/app/components/atoms/ButtonLink'

/**
 * The same muted, looping performance embed the main WordPress site's
 * homepage uses (Idalia Dance Company — "The Rebirth Project" live) — no
 * new video needed. start/end clip the same 191s–208s performance segment
 * the WordPress theme's background video plays on loop.
 */
const HERO_VIDEO_ID = 'KDB3HsqXkkY'
const HERO_VIDEO_SRC = `https://www.youtube.com/embed/${HERO_VIDEO_ID}?autoplay=1&mute=1&loop=1&controls=0&playlist=${HERO_VIDEO_ID}&start=191&end=208`

/**
 * Dark gradient fallback, layered like the wireframe's .hero-cinematic: it
 * sits behind the video iframe so the band never flashes white while the
 * embed loads — and is all that remains when the video is hidden (mobile,
 * reduced motion) or fails to load. Colours come from the design tokens.
 */
const BACKDROP_GRADIENT = [
    'radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--color-brand) 28%, transparent), transparent 55%)',
    'radial-gradient(ellipse at 20% 90%, color-mix(in srgb, var(--color-accent) 50%, transparent), transparent 60%)',
    'linear-gradient(165deg, color-mix(in srgb, var(--color-accent) 22%, var(--color-black)) 0%, var(--color-black) 70%)',
].join(', ')

/** Readability scrim over the video (and gradient), as in the wireframe. */
const OVERLAY_SCRIM =
    'linear-gradient(to bottom, color-mix(in srgb, var(--color-overlay-dark) 45%, transparent), color-mix(in srgb, var(--color-overlay-dark) 75%, transparent))'

/**
 * The signed-out home page's cinematic hero: a full-width dark band with a
 * muted, looping performance video behind a dark scrim, carrying the value
 * proposition and a single "Browse courses" action (anchored to the courses
 * section). Sign-in is demoted to a small Clerk text link — sign-up happens
 * on course detail pages, so there is no sign-up button here.
 *
 * The backdrop is decorative: aria-hidden, pointer-events-none and out of
 * the tab order, so it never steals clicks or focus from the CTAs. It plays
 * on every screen size — the 16:9 embed is oversized and centre-cropped so
 * it covers the band like a background video (no letterbox bars on portrait
 * phones) — and hides under reduced-motion preferences, leaving the gradient
 * fallback.
 */
export default function HomeHero() {
    return (
        <section
            data-testid="home-hero"
            className="relative flex min-h-[58vh] items-center justify-center overflow-hidden px-6 py-16 text-center sm:py-20"
            style={{ backgroundImage: BACKDROP_GRADIENT }}
        >
            {/* Backdrop video — cover-cropped to fill the band; hidden for
                reduced motion. The min-width/min-height pair keeps the iframe
                at 16:9 whichever dimension dominates (portrait: width-bound,
                landscape: height-bound), centred so the band crops the edges. */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 motion-reduce:hidden"
            >
                <iframe
                    src={HERO_VIDEO_SRC}
                    title="Idalia Dance Company performing live"
                    allow="autoplay; encrypted-media; picture-in-picture"
                    loading="eager"
                    tabIndex={-1}
                    className="absolute left-1/2 top-1/2 h-full w-full min-h-[56.25vw] min-w-[177.78vh] -translate-x-1/2 -translate-y-1/2 border-0 pointer-events-none"
                />
            </div>

            {/* Dark scrim keeps the white text readable over the footage */}
            <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{ backgroundImage: OVERLAY_SCRIM }}
            />

            <div className="relative z-10 flex w-full max-w-3xl flex-col items-center gap-5">
                <p className="text-sm font-bold uppercase tracking-[0.14em] text-[var(--color-brand)]">
                    Catherine Idalia · Online dance courses
                </p>
                <h1 className="text-3xl font-bold leading-[1.1] tracking-tight text-[var(--color-white)] sm:text-5xl">
                    Learn belly dance and fusion from home
                </h1>
                <p className="max-w-[34rem] text-base leading-relaxed text-[var(--color-white)]/85 sm:text-lg">
                    Get lifetime access to step-by-step video courses with Catherine Idalia.
                    Courses feature technique, drills, choreography, performance skills and
                    exploratory exercises.
                </p>
                <ButtonLink href="#courses" variant="secondary" size="md" className="mt-2">
                    Browse courses
                </ButtonLink>
                <SignInButton forceRedirectUrl="/">
                    <span
                        data-testid="home-sign-in"
                        className="mt-1 cursor-pointer text-sm text-[var(--color-white)]/75 underline underline-offset-[3px] transition-colors hover:text-[var(--color-white)]"
                    >
                        Already have an account? Sign in
                    </span>
                </SignInButton>
            </div>
        </section>
    )
}