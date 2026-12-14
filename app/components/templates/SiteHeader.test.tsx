// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Mutable auth + pathname state so vi.mock factories (hoisted above imports)
// can read the current values at render time.
const { authState, navState } = vi.hoisted(() => ({
  authState: { signedIn: false },
  navState: { pathname: '/' },
}))

vi.mock('@clerk/nextjs', () => ({
  Show: ({ children }: { children: React.ReactNode }) =>
    authState.signedIn ? children : null,
  UserButton: () => <div data-testid="user-button" />,
}))

vi.mock('next/navigation', () => ({
  usePathname: () => navState.pathname,
}))

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    className,
    'aria-current': ariaCurrent,
    'aria-label': ariaLabel,
  }: {
    href: string
    children: React.ReactNode
    className?: string
    'aria-current'?: React.AriaAttributes['aria-current']
    'aria-label'?: string
  }) => (
    <a href={href} className={className} aria-current={ariaCurrent} aria-label={ariaLabel}>
      {children}
    </a>
  ),
}))

vi.mock('next/image', () => ({
  default: ({
    src,
    alt,
  }: {
    src: string
    alt: string
  }) => (
    // eslint-disable-next-line @next/next/no-img-element -- jsdom test double for next/image
    <img src={src} alt={alt} />
  ),
}))

import SiteHeader from '@/app/components/templates/SiteHeader'

const MAIN_SITE = 'https://catherineidalia.co.uk'

const EXPECTED_MENU: Array<[string, string]> = [
  ['Home', `${MAIN_SITE}/`],
  ['About', `${MAIN_SITE}/about/`],
  ['Learn to Dance', `${MAIN_SITE}/learn-to-dance/`],
  ['Idalia Dance Company', `${MAIN_SITE}/idalia-dance-company/`],
  ['Book', `${MAIN_SITE}/book/`],
  ['Contact', `${MAIN_SITE}/contact/`],
]

describe('SiteHeader', () => {
  beforeEach(() => {
    authState.signedIn = false
    navState.pathname = '/'
  })

  afterEach(() => {
    cleanup()
  })

  describe('branding', () => {
    it('renders the brand logo linking to the courses home', () => {
      render(<SiteHeader />)

      const logoLinks = screen
        .getAllByRole('link', { name: 'Catherine Idalia — home' })
      // One logo in the desktop layout and one in the mobile layout.
      expect(logoLinks).toHaveLength(2)
      for (const link of logoLinks) {
        expect(link.getAttribute('href')).toBe('/')
        const img = link.querySelector('img')
        expect(img?.getAttribute('src')).toBe('/catherine-idalia-logo.png')
        expect(img?.getAttribute('alt')).toBe(
          'Catherine Idalia — fusion performer and choreographer',
        )
      }
    })

    it('renders the full menu in both the desktop and mobile navs', () => {
      render(<SiteHeader />)

      const navs = document.querySelectorAll('header nav')
      expect(navs).toHaveLength(2)
      for (const nav of navs) {
        expect(nav.querySelectorAll('a')).toHaveLength(EXPECTED_MENU.length)
      }
    })
  })

  describe('menu', () => {
    it('renders every menu item with its main-site link', () => {
      render(<SiteHeader />)

      for (const [label, href] of EXPECTED_MENU) {
        // Desktop and mobile layouts each render the item.
        const links = screen.getAllByRole('link', { name: label })
        expect(links.length).toBeGreaterThan(0)
        for (const link of links) {
          expect(link.getAttribute('href')).toBe(href)
        }
      }
    })

    it('links the first menu item (Home) to the main site, not the app', () => {
      render(<SiteHeader />)

      const homeLinks = screen.getAllByRole('link', { name: 'Home' })
      for (const link of homeLinks) {
        expect(link.getAttribute('href')).toBe(`${MAIN_SITE}/`)
      }
    })
  })

  describe('mobile menu toggle', () => {
    it('starts closed with the "Open menu" hamburger', () => {
      render(<SiteHeader />)

      const toggle = screen.getByRole('button', { name: 'Open menu' })
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
      expect(toggle.getAttribute('aria-controls')).toBe('site-nav')
    })

    it('opens the menu when the hamburger is clicked', async () => {
      render(<SiteHeader />)

      await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))

      const toggle = screen.getByRole('button', { name: 'Close menu' })
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
      // The nav panel is wired to the toggle, contains the menu items, and
      // switches to its expanded (visible) classes.
      const nav = document.getElementById('site-nav')
      expect(nav).toBeTruthy()
      expect(nav!.querySelectorAll('a')).toHaveLength(EXPECTED_MENU.length)
      expect(nav!.className).toContain('max-h-[480px]')
      expect(nav!.className).toContain('opacity-100')
      expect(nav!.className).not.toContain('max-h-0')
    })

    it('morphs the hamburger lines into an X while open', async () => {
      render(<SiteHeader />)
      const button = screen.getByRole('button', { name: 'Open menu' })
      const lines = () => button.querySelectorAll('span')

      // Closed: top / middle / bottom bars.
      expect(lines()[0].className).toContain('top-0')
      expect(lines()[1].className).toContain('opacity-100')
      expect(lines()[2].className).toContain('bottom-0')

      await userEvent.click(button)

      // Open: outer bars rotate into an X, middle bar hides.
      expect(lines()[0].className).toContain('rotate-45')
      expect(lines()[1].className).toContain('opacity-0')
      expect(lines()[2].className).toContain('-rotate-45')
    })

    it('keeps the nav panel collapsed (hidden) while closed', () => {
      render(<SiteHeader />)

      const nav = document.getElementById('site-nav')
      expect(nav!.className).toContain('max-h-0')
      expect(nav!.className).toContain('opacity-0')
    })

    it('closes the menu again when the toggle is clicked twice', async () => {
      render(<SiteHeader />)

      const open = screen.getByRole('button', { name: 'Open menu' })
      await userEvent.click(open)
      await userEvent.click(screen.getByRole('button', { name: 'Close menu' }))

      expect(open.getAttribute('aria-expanded')).toBe('false')
    })

    it('closes the menu when the route changes', async () => {
      const { rerender } = render(<SiteHeader />)

      await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))
      expect(
        screen.getByRole('button', { name: 'Close menu' }).getAttribute('aria-expanded'),
      ).toBe('true')

      // Simulate navigation to another route and re-render the same instance.
      navState.pathname = '/courses/abc'
      rerender(<SiteHeader />)

      expect(
        screen.getByRole('button', { name: 'Open menu' }).getAttribute('aria-expanded'),
      ).toBe('false')
    })
  })

  describe('menu item styling', () => {
    it('uses the compact 15px item padding on mobile and 25px from the desktop breakpoint up', () => {
      render(<SiteHeader />)

      const link = screen.getAllByRole('link', { name: 'About' })[0]
      // Mobile (<768px): 15px y-padding; desktop (md+): 25px y-padding —
      // matching the main site's menu metrics.
      expect(link.className).toContain('py-[15px]')
      expect(link.className).toContain('md:py-[25px]')
      expect(link.className).toContain('uppercase')
      expect(link.className).toContain('text-[var(--color-accent)]')
      expect(link.className).toContain('whitespace-nowrap')
    })
  })

  describe('signed-in state', () => {
    it('hides the user button when signed out', () => {
      render(<SiteHeader />)

      expect(screen.queryByTestId('user-button')).toBeNull()
    })

    it('shows the user button in both layouts when signed in', () => {
      authState.signedIn = true
      render(<SiteHeader />)

      expect(screen.getAllByTestId('user-button')).toHaveLength(2)
    })
  })
})