'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Show, UserButton } from '@clerk/nextjs'

const MAIN_SITE = 'https://catherineidalia.co.uk'

/**
 * The site menu mirrors the main WordPress site (catherineidalia.co.uk) so
 * the courses subdomain feels like one brand — every item links to the
 * corresponding page on the main site. The logo links back to the courses
 * app's own home.
 */
const NAV_ITEMS = [
  { label: 'Home', href: `${MAIN_SITE}/` },
  { label: 'About', href: `${MAIN_SITE}/about/` },
  { label: 'Learn to Dance', href: `${MAIN_SITE}/learn-to-dance/` },
  { label: 'Idalia Dance Company', href: `${MAIN_SITE}/idalia-dance-company/` },
  { label: 'Book', href: `${MAIN_SITE}/book/` },
  { label: 'Contact', href: `${MAIN_SITE}/contact/` },
] as const

const NAV_LINK_CLASS =
  'block whitespace-nowrap px-3 py-[15px] font-nav text-[0.8125rem] font-semibold uppercase tracking-[0.1rem] md:py-[25px] ' +
  'text-[var(--color-accent)] transition-colors hover:text-[var(--color-accent-hover)]'

function NavLink({ href, label }: { href: string; label: string }) {
  // Every menu item is an absolute link to the main site (see NAV_ITEMS),
  // so there is no "current page" state to mark up here.
  return (
    <Link href={href} className={NAV_LINK_CLASS}>
      {label}
    </Link>
  )
}

function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" aria-label="Catherine Idalia — home" className="inline-block">
      <Image
        src="/catherine-idalia-logo.png"
        alt="Catherine Idalia — fusion performer and choreographer"
        width={1024}
        height={384}
        priority
        className={className}
      />
    </Link>
  )
}

/**
 * Site header, unified with the main WordPress site's ChicRadiant header:
 * logo on the left with the menu on the right on desktop; a centred logo and
 * an animated hamburger (three lines that morph into an ✕) on mobile.
 */
export default function SiteHeader() {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)

  // Close the mobile menu whenever the route changes (reset-during-render so
  // no effect is needed).
  const [prevPathname, setPrevPathname] = useState(pathname)
  if (prevPathname !== pathname) {
    setPrevPathname(pathname)
    setMenuOpen(false)
  }

  return (
    <header className="relative w-full bg-[var(--header-background)]">
      {/* ── Desktop (≥768px, the main site's mobile-menu breakpoint) ─────── */}
      {/* Like the WordPress theme, the header's height is defined by the menu
          wrapper: the logo keeps its fixed 354 × 133 size, is vertically
          centred and overflows the header band (it never squashes). Menu
          items wrap onto extra lines — right-aligned, like the main site —
          but the text within an item never wraps. */}
      <div className="relative mx-auto hidden w-full max-w-[1140px] px-5 md:block">
        <div className="absolute left-5 top-1/2 -translate-y-1/2">
          <Logo className="h-[133px] w-auto" />
        </div>
        <nav aria-label="Main" className="ml-[375px] flex items-center justify-end py-[25px]">
          <ul className="flex flex-wrap items-center justify-end">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <NavLink href={item.href} label={item.label} />
              </li>
            ))}
          </ul>
          <Show when="signed-in">
            <div className="ml-4 shrink-0">
              <UserButton />
            </div>
          </Show>
        </nav>
      </div>

      {/* ── Mobile ───────────────────────────────────────────────────── */}
      <div className="flex flex-col items-center px-5 pb-2 pt-5 md:hidden">
        {/* The main site shows the logo near-full-width on mobile. */}
        <Logo className="mx-auto h-auto w-full max-w-[360px]" />

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="site-nav"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          className="relative mb-2 mt-4 h-5 w-6 cursor-pointer"
        >
          <span
            aria-hidden="true"
            className={`absolute left-0 h-[3px] w-full bg-[var(--color-text-body)] transition-all duration-200 ${
              menuOpen
                ? 'top-1/2 -translate-y-1/2 rotate-45'
                : 'top-0'
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute left-0 top-1/2 h-[3px] w-full -translate-y-1/2 bg-[var(--color-text-body)] transition-all duration-200 ${
              menuOpen ? 'opacity-0' : 'opacity-100'
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute left-0 h-[3px] w-full bg-[var(--color-text-body)] transition-all duration-200 ${
              menuOpen
                ? 'top-1/2 -translate-y-1/2 -rotate-45'
                : 'bottom-0'
            }`}
          />
        </button>

        <div
          id="site-nav"
          className={`w-full overflow-hidden transition-all duration-300 ${
            menuOpen ? 'max-h-[480px] opacity-100' : 'max-h-0 opacity-0'
          }`}
        >
          <nav aria-label="Main">
            <ul className="flex flex-col items-center text-center">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <NavLink href={item.href} label={item.label} />
                </li>
              ))}
              <Show when="signed-in">
                <li className="flex list-none justify-center py-3">
                  <UserButton />
                </li>
              </Show>
            </ul>
          </nav>
        </div>
      </div>
    </header>
  )
}