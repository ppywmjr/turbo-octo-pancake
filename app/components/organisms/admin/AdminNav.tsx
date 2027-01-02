'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

/**
 * Entity navigation for the admin area. Each future admin entity (plans,
 * emails, …) adds one entry here — the gate lives in app/admin/layout.tsx.
 */
const LINKS: Array<{ href: string; label: string; match: (pathname: string) => boolean }> = [
  {
    href: '/admin',
    label: 'Courses',
    // The course list and the per-course manager both count as "Courses".
    match: (p) => p === '/admin' || p.startsWith('/admin/courses'),
  },
  {
    href: '/admin/videos',
    label: 'Video library',
    match: (p) => p.startsWith('/admin/videos'),
  },
  {
    href: '/admin/emails',
    label: 'Emails',
    match: (p) => p.startsWith('/admin/emails'),
  },
]

export default function AdminNav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Admin"
      className="border-b border-[var(--color-surface-row-even)] bg-[var(--color-white)]"
    >
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-8 flex items-center gap-1 h-14">
        <span className="font-bold text-[var(--color-text-primary)] mr-4 text-sm uppercase tracking-wide">
          Admin
        </span>
        {LINKS.map(({ href, label, match }) => {
          const active = match(pathname)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={[
                'px-4 py-2 rounded-full text-sm font-semibold transition-colors',
                active
                  ? 'bg-[var(--color-brand)] text-black'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-brand)]/10 hover:text-[var(--color-text-primary)]',
              ].join(' ')}
            >
              {label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}