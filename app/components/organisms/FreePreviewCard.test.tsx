// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} />
  ),
}))
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; 'aria-label'?: string }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}))

import FreePreviewCard from '@/app/components/organisms/FreePreviewCard'
import type { Course } from '@/app/types/course'

const BASE_COURSE: Course = {
  id: 'course-uuid-free',
  title: 'Free Sampler',
  description: 'A taste of the site',
  thumbnail: 'https://example.com/thumb.jpg',
  sortOrder: 10,
  isFree: true,
  teaserVideo: null,
  plans: [],
}

const TEASER_COURSE: Course = {
  ...BASE_COURSE,
  id: 'course-uuid-paid',
  title: 'Safra',
  isFree: false,
  teaserVideo: {
    id: 'vid-teaser',
    title: 'Safra Lesson 1',
    url: 'https://www.youtube.com/watch?v=abc123',
    thumbnail: 'https://example.com/teaser.jpg',
  },
}

describe('FreePreviewCard', () => {
  afterEach(cleanup)

  it('renders the course title and description', () => {
    render(<FreePreviewCard course={BASE_COURSE} />)

    expect(screen.getByText('Free Sampler')).toBeTruthy()
    expect(screen.getByText('A taste of the site')).toBeTruthy()
  })

  it('labels and links a free course to its detail page', () => {
    render(<FreePreviewCard course={BASE_COURSE} />)

    expect(screen.getByText('Free')).toBeTruthy()
    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/courses/course-uuid-free')
    expect(link.getAttribute('aria-label')).toBe('Free Sampler — Free course')
  })

  it('links a single-video free course straight to its watch page', () => {
    render(<FreePreviewCard course={BASE_COURSE} firstVideoId="vid-only" />)

    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/courses/course-uuid-free/videos/vid-only')
  })

  it('ignores firstVideoId for a paid teaser course', () => {
    render(<FreePreviewCard course={TEASER_COURSE} firstVideoId="vid-only" />)

    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/courses/course-uuid-paid/videos/vid-teaser')
  })

  it('labels a paid course with a teaser as a free preview', () => {
    render(<FreePreviewCard course={TEASER_COURSE} />)

    expect(screen.getByText('Free preview')).toBeTruthy()
    const link = screen.getByRole('link')
    expect(link.getAttribute('aria-label')).toBe('Safra — Free preview')
  })

  it('renders the course title as a heading (no section heading surrounds the card)', () => {
    render(<FreePreviewCard course={BASE_COURSE} />)

    expect(screen.getByRole('heading', { name: 'Free Sampler' })).toBeTruthy()
  })

  it('links a teaser course straight to the teaser watch page', () => {
    render(<FreePreviewCard course={TEASER_COURSE} />)

    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/courses/course-uuid-paid/videos/vid-teaser')
  })

  it('renders the thumbnail image when set', () => {
    render(<FreePreviewCard course={BASE_COURSE} />)

    const img = screen.getByAltText('Free Sampler')
    expect(img.getAttribute('src')).toBe('https://example.com/thumb.jpg')
  })

  it('renders the fallback glyph when there is no thumbnail', () => {
    render(<FreePreviewCard course={{ ...BASE_COURSE, thumbnail: null }} />)

    expect(screen.getByText('🎓')).toBeTruthy()
  })

  it('omits the description when the course has none', () => {
    render(<FreePreviewCard course={{ ...BASE_COURSE, description: null }} />)

    expect(screen.queryByText('A taste of the site')).toBeNull()
  })
})