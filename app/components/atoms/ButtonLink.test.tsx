// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; 'aria-label'?: string }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}))

import ButtonLink from '@/app/components/atoms/ButtonLink'

describe('ButtonLink', () => {
  afterEach(cleanup)

  it('renders a link with the given href', () => {
    render(<ButtonLink href="/courses/plan-1">Continue</ButtonLink>)

    const link = screen.getByRole('link', { name: 'Continue' })
    expect(link.getAttribute('href')).toBe('/courses/plan-1')
  })

  it('applies the primary variant classes by default', () => {
    render(<ButtonLink href="/">Go</ButtonLink>)

    const link = screen.getByRole('link', { name: 'Go' })
    expect(link.className).toContain('bg-[var(--color-brand)]')
  })

  it('applies the secondary variant classes when requested', () => {
    render(
      <ButtonLink href="/" variant="secondary">
        Go
      </ButtonLink>,
    )

    const link = screen.getByRole('link', { name: 'Go' })
    expect(link.className).toContain('border-[var(--color-brand)]')
  })

  it('passes through an aria label', () => {
    render(
      <ButtonLink href="/" ariaLabel="Go somewhere">
        Go
      </ButtonLink>,
    )

    const link = screen.getByRole('link', { name: 'Go somewhere' })
    expect(link).toBeTruthy()
  })

  it('merges a custom className', () => {
    render(
      <ButtonLink href="/" className="w-full">
        Go
      </ButtonLink>,
    )

    const link = screen.getByRole('link', { name: 'Go' })
    expect(link.className).toContain('w-full')
  })
})
