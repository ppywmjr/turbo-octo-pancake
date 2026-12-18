// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}))

import VideoUnlockCta from '@/app/components/molecules/VideoUnlockCta'

describe('VideoUnlockCta', () => {
  afterEach(cleanup)

  it('renders the free-preview message', () => {
    render(<VideoUnlockCta courseId="course-1" />)

    expect(screen.getByText(/this is a free preview/i)).toBeTruthy()
  })

  it('links to the course detail page', () => {
    render(<VideoUnlockCta courseId="course-1" />)

    const link = screen.getByRole('link', { name: /see course & pricing/i })
    expect(link.getAttribute('href')).toBe('/courses/course-1')
  })
})