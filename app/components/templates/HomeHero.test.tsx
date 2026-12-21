// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('@clerk/nextjs', () => ({
  SignInButton: ({
    children,
    forceRedirectUrl,
  }: {
    children: React.ReactNode
    forceRedirectUrl?: string
  }) => (
    <div data-testid="sign-in-button" data-redirect-url={forceRedirectUrl}>
      {children}
    </div>
  ),
}))

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string
    children: React.ReactNode
    'aria-label'?: string
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

import HomeHero from '@/app/components/templates/HomeHero'

describe('HomeHero', () => {
  afterEach(cleanup)

  it('renders the kicker, H1 and subtitle', () => {
    render(<HomeHero />)

    expect(screen.getByText('Catherine Idalia · Online dance courses')).toBeTruthy()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Learn belly dance and fusion from home' }),
    ).toBeTruthy()
    expect(
      screen.getByText(
        'Step-by-step video courses with Catherine Idalia. Technique, choreography, performance skills and exploratory exercises.',
      ),
    ).toBeTruthy()
  })

  it('offers a single "Browse courses" CTA anchored to the courses section', () => {
    render(<HomeHero />)

    const link = screen.getByRole('link', { name: 'Browse courses' })
    expect(link.getAttribute('href')).toBe('#courses')
  })

  it('has no sign-up action — sign-up happens on course detail pages', () => {
    render(<HomeHero />)

    expect(screen.queryByText(/sign up/i)).toBeNull()
  })

  it('renders the sign-in link as a Clerk SignInButton redirecting to /', () => {
    render(<HomeHero />)

    expect(screen.getByText('Already have an account? Sign in')).toBeTruthy()
    const wrapper = screen.getByTestId('sign-in-button')
    expect(wrapper.getAttribute('data-redirect-url')).toBe('/')
  })

  it('embeds the looping muted performance video behind the content', () => {
    render(<HomeHero />)

    const iframe = document.querySelector('iframe')
    expect(iframe).toBeTruthy()
    expect(iframe?.getAttribute('title')).toBe('Idalia Dance Company performing live')
    const src = iframe?.getAttribute('src') ?? ''
    expect(src).toContain('youtube.com/embed/KDB3HsqXkkY')
    expect(src).toContain('autoplay=1')
    expect(src).toContain('mute=1')
    expect(src).toContain('loop=1')
    expect(iframe?.getAttribute('loading')).toBe('eager')
    expect(iframe?.getAttribute('allow')).toBe('autoplay; encrypted-media; picture-in-picture')
  })

  it('keeps the backdrop decorative: aria-hidden, non-interactive, out of the tab order', () => {
    render(<HomeHero />)

    const backdrop = document.querySelector('iframe')?.parentElement
    expect(backdrop?.getAttribute('aria-hidden')).toBe('true')
    const iframe = document.querySelector('iframe')
    expect(iframe?.className).toContain('pointer-events-none')
    expect(backdrop?.className).toContain('pointer-events-none')
    expect(iframe?.getAttribute('tabindex')).toBe('-1')
  })

  it('hides the backdrop on small screens and under reduced motion', () => {
    render(<HomeHero />)

    const backdrop = document.querySelector('iframe')?.parentElement
    expect(backdrop?.className).toContain('hidden')
    expect(backdrop?.className).toContain('sm:block')
    expect(backdrop?.className).toContain('motion-reduce:hidden')
  })
})