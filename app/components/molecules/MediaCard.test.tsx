// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { ReactNode } from 'react'

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: { href: string; children: ReactNode; 'aria-label'?: string }) => (
    <a href={href} aria-label={rest['aria-label']}>
      {children}
    </a>
  ),
}))

import MediaCard from '@/app/components/molecules/MediaCard'

function renderCard(props: Partial<React.ComponentProps<typeof MediaCard>> = {}) {
  return render(
    <MediaCard
      imageSection={<div data-testid="image-section" />}
      title="Flutter Course"
      description="Master Flutter development"
      {...props}
    />,
  )
}

describe('MediaCard', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders the image section, title and description', () => {
    renderCard()

    expect(screen.getByTestId('image-section')).toBeTruthy()
    expect(screen.getByText('Flutter Course')).toBeTruthy()
    expect(screen.getByText('Master Flutter development')).toBeTruthy()
  })

  it('renders as a link when href is provided', () => {
    renderCard({ href: '/courses/flutter' })

    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/courses/flutter')
    expect(link.textContent).toContain('Flutter Course')
  })

  it('renders as a plain card (no link) when href is omitted', () => {
    renderCard()

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('Flutter Course')).toBeTruthy()
  })

  it('applies the aria label to the card', () => {
    renderCard({ href: '/courses/flutter', ariaLabel: 'Flutter course card' })

    expect(screen.getByLabelText('Flutter course card')).toBeTruthy()
  })

  it('omits the description when it is null', () => {
    renderCard({ description: null })

    expect(screen.getByText('Flutter Course')).toBeTruthy()
    expect(screen.queryByText('Master Flutter development')).toBeNull()
  })

  it('renders action content when provided', () => {
    renderCard({ href: '/courses/flutter', actionContent: <div data-testid="action" /> })

    expect(screen.getByTestId('action')).toBeTruthy()
  })

  it('renders no action area when action content is omitted', () => {
    renderCard({ href: '/courses/flutter' })

    expect(screen.queryByTestId('action')).toBeNull()
    expect(screen.getByText('Flutter Course')).toBeTruthy()
  })

  it('renders action content on plain cards too', () => {
    renderCard({ actionContent: <div data-testid="action" /> })

    expect(screen.getByTestId('action')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })
})