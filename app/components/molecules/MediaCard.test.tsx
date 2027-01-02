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

  it('sizes the thumbnail with the geometry aspect ratio (default = 16:9)', () => {
    renderCard({ href: '/courses/flutter' })

    const imageArea = screen.getByTestId('image-section').parentElement as HTMLElement
    expect(imageArea.classList.contains('aspect-video')).toBe(true)
    expect(imageArea.classList.contains('overflow-hidden')).toBe(true)
  })

  it('uses the tall geometry aspect ratio (480x265) for course cards', () => {
    renderCard({ href: '/courses/flutter', geometry: 'tall' })

    const imageArea = screen.getByTestId('image-section').parentElement as HTMLElement
    expect(imageArea.classList.contains('aspect-[480/265]')).toBe(true)
  })

  it('lays the text area out at its natural height and pins action content to the bottom', () => {
    renderCard({ href: '/courses/flutter', actionContent: <div data-testid="action" /> })

    // The body div (title/description container) carries the padding but no
    // flex-share classes — text height never shrinks with the image.
    const body = screen.getByText('Flutter Course').parentElement as HTMLElement
    expect(body.classList.contains('p-4')).toBe(true)

    // Action content sticks to the card bottom on equal-height rows.
    const actionArea = screen.getByTestId('action').parentElement as HTMLElement
    expect(actionArea.classList.contains('mt-auto')).toBe(true)
    expect(actionArea.classList.contains('px-4')).toBe(true)
    expect(actionArea.classList.contains('pb-4')).toBe(true)
  })
})