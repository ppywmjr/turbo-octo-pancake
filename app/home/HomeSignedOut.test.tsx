// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('server-only', () => ({}))

// Mock child components
vi.mock('@/app/components/molecules/HeroCTA', () => ({
  default: () => <div data-testid="hero-cta" />,
}))

vi.mock('@/app/components/atoms/BrandDivider', () => ({
  default: () => <hr data-testid="brand-divider" />,
}))

vi.mock('@/app/components/molecules/ErrorNotification', () => ({
  default: ({ error }: { error: string | undefined }) =>
    error ? <div data-testid="error-notification" data-error={error}>Error: {error}</div> : null,
}))

vi.mock('@/app/components/templates/CardsSection', () => ({
  default: ({ title, cards }: { title: string; cards: React.ReactNode[] }) => (
    <section data-testid="cards-section" data-section-title={title}>
      <h2>{title}</h2>
      <div data-testid={`section-${title}`}>{cards}</div>
    </section>
  ),
}))

vi.mock('@/app/components/organisms/CourseCatalogCard', () => ({
  default: ({ course }: { course: { id: string; title: string } }) => (
    <div data-testid="catalog-card" data-course-id={course.id}>
      <span>{course.title}</span>
    </div>
  ),
}))

vi.mock('@/app/components/organisms/FreePreviewCard', () => ({
  default: ({ course }: { course: { id: string; title: string } }) => (
    <div data-testid="free-preview-card" data-course-id={course.id}>
      <span>{course.title}</span>
    </div>
  ),
}))

import HomeSignedOut from '@/app/home/HomeSignedOut'
import type { Course } from '@/app/types/course'

const PAID_COURSE: Course = {
  id: 'course-uuid-paid',
  title: 'Safra',
  description: 'Heart performance retreat 2026',
  thumbnail: null,
  sortOrder: 0,
  isFree: false,
  teaserVideo: null,
  plans: [],
}

const TEASER_COURSE: Course = {
  ...PAID_COURSE,
  teaserVideo: {
    id: 'vid-teaser',
    title: 'Safra Lesson 1',
    url: 'https://www.youtube.com/watch?v=abc123',
    thumbnail: 'https://example.com/teaser.jpg',
  },
}

const FREE_COURSE: Course = {
  ...PAID_COURSE,
  id: 'course-uuid-free',
  title: 'Free Sampler',
  isFree: true,
}

function renderHome(courses: Course[], errorCode?: string) {
  return render(<HomeSignedOut errorCode={errorCode} courses={courses} />)
}

describe('HomeSignedOut', () => {
  afterEach(cleanup)

  it('renders the hero with the brand name and tagline', () => {
    renderHome([])

    expect(screen.getByRole('heading', { name: 'Catherine Idalia' })).toBeTruthy()
    expect(screen.getByText('online dance courses')).toBeTruthy()
    expect(screen.getByTestId('hero-cta')).toBeTruthy()
  })

  describe('Watch for free section', () => {
    it('features a free course above the catalog', () => {
      renderHome([PAID_COURSE, FREE_COURSE])

      const sections = screen.getAllByTestId('cards-section')
      expect(sections[0].getAttribute('data-section-title')).toBe('Watch for free')
      expect(screen.getByTestId('free-preview-card').getAttribute('data-course-id')).toBe('course-uuid-free')
    })

    it('falls back to a paid course with a teaser video', () => {
      renderHome([PAID_COURSE, TEASER_COURSE])

      expect(screen.getByTestId('free-preview-card').getAttribute('data-course-id')).toBe('course-uuid-paid')
    })

    it('prefers the free course when both exist', () => {
      renderHome([TEASER_COURSE, FREE_COURSE])

      expect(screen.getByTestId('free-preview-card').getAttribute('data-course-id')).toBe('course-uuid-free')
    })

    it('is absent when no course offers free content', () => {
      renderHome([PAID_COURSE])

      expect(screen.queryByTestId('free-preview-card')).toBeNull()
      expect(screen.queryByText('Watch for free')).toBeNull()
    })

    it('renders on its own when there are no other courses', () => {
      renderHome([FREE_COURSE])

      expect(screen.getByTestId('free-preview-card')).toBeTruthy()
    })
  })

  describe('course catalog', () => {
    it('renders every course as a catalog card', () => {
      renderHome([PAID_COURSE, FREE_COURSE])

      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(2)
    })

    it('is absent when there are no courses and no free content', () => {
      renderHome([])

      expect(screen.queryAllByTestId('catalog-card')).toHaveLength(0)
      expect(screen.queryByText('Courses')).toBeNull()
    })
  })

  it('shows the error notification when an error code is present', () => {
    renderHome([], 'unauthorized')

    expect(screen.getByTestId('error-notification').getAttribute('data-error')).toBe('unauthorized')
  })
})