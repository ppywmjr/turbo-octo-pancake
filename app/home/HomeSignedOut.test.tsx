// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('server-only', () => ({}))

// Mock child components
vi.mock('@/app/components/templates/HomeHero', () => ({
  default: () => <div data-testid="home-hero" />,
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
  default: ({
    course,
    firstVideoId,
  }: {
    course: { id: string; title: string }
    firstVideoId?: string | null
  }) => (
    <div
      data-testid="free-preview-card"
      data-course-id={course.id}
      data-first-video-id={firstVideoId ?? undefined}
    >
      <span>{course.title}</span>
    </div>
  ),
}))

import HomeSignedOut from '@/app/home/HomeSignedOut'
import type { Course } from '@/app/types/course'
import type { Video } from '@/app/types/video'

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
  id: 'course-uuid-teaser',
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

const VIDEO_ONE: Video = {
  id: 'vid-one',
  title: 'Lesson 1',
  url: 'https://www.youtube.com/watch?v=one',
  thumbnail: 'https://example.com/one.jpg',
  watched: false,
  progressSecs: 0,
  isLocked: false,
}

const VIDEO_TWO: Video = {
  ...VIDEO_ONE,
  id: 'vid-two',
  title: 'Lesson 2',
  url: 'https://www.youtube.com/watch?v=two',
}

function renderHome(courses: Course[], errorCode?: string, freeCourseVideos?: Video[] | null) {
  return render(
    <HomeSignedOut
      errorCode={errorCode}
      courses={courses}
      freeCourseVideos={freeCourseVideos}
    />,
  )
}

describe('HomeSignedOut', () => {
  afterEach(cleanup)

  it('renders the cinematic hero', () => {
    renderHome([])

    expect(screen.getByTestId('home-hero')).toBeTruthy()
  })

  describe('Watch for free section', () => {
    it('features a free course above the catalog, in a labelled section without a heading', () => {
      renderHome([PAID_COURSE, FREE_COURSE])

      const section = screen.getByRole('region', { name: 'Watch for free' })
      expect(section.querySelector('[data-testid="free-preview-card"]')).toBeTruthy()
      expect(screen.getByTestId('free-preview-card').getAttribute('data-course-id')).toBe('course-uuid-free')
      expect(screen.queryByText('Watch for free')).toBeNull()
    })

    it('falls back to a paid course with a teaser video', () => {
      renderHome([PAID_COURSE, TEASER_COURSE])

      expect(screen.getByTestId('free-preview-card').getAttribute('data-course-id')).toBe('course-uuid-teaser')
    })

    it('prefers the free course when both exist', () => {
      renderHome([TEASER_COURSE, FREE_COURSE])

      expect(screen.getByTestId('free-preview-card').getAttribute('data-course-id')).toBe('course-uuid-free')
    })

    it('is absent when no course offers free content', () => {
      renderHome([PAID_COURSE])

      expect(screen.queryByTestId('free-preview-card')).toBeNull()
      expect(screen.queryByRole('region', { name: 'Watch for free' })).toBeNull()
    })

    it('renders on its own when there are no other courses', () => {
      renderHome([FREE_COURSE])

      expect(screen.getByTestId('free-preview-card')).toBeTruthy()
    })

    it('links a single-video free course straight to its watch page', () => {
      renderHome([FREE_COURSE], undefined, [VIDEO_ONE])

      expect(
        screen.getByTestId('free-preview-card').getAttribute('data-first-video-id'),
      ).toBe('vid-one')
    })

    it('keeps the course detail page for free courses with multiple videos', () => {
      renderHome([FREE_COURSE], undefined, [VIDEO_ONE, VIDEO_TWO])

      expect(
        screen.getByTestId('free-preview-card').getAttribute('data-first-video-id'),
      ).toBeNull()
    })

    it('keeps the course detail page when the syllabus is unavailable', () => {
      renderHome([FREE_COURSE], undefined, null)

      expect(
        screen.getByTestId('free-preview-card').getAttribute('data-first-video-id'),
      ).toBeNull()
    })

    it('does not link a teaser course through the free-course syllabus', () => {
      // No free course, but a paid teaser course is featured; freeCourseVideos
      // (null here, as no free course exists) must not affect the card.
      renderHome([PAID_COURSE, TEASER_COURSE], undefined, null)

      expect(
        screen.getByTestId('free-preview-card').getAttribute('data-first-video-id'),
      ).toBeNull()
    })
  })

  describe('course catalog', () => {
    it('renders the catalog without the featured sample course', () => {
      renderHome([PAID_COURSE, FREE_COURSE])

      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(1)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-paid')
      expect(screen.getByTestId('free-preview-card').getAttribute('data-course-id')).toBe('course-uuid-free')
    })

    it('excludes a featured teaser course from the catalog too', () => {
      renderHome([PAID_COURSE, TEASER_COURSE])

      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(1)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-paid')
    })

    it('hides the catalog when the sample course is the only course', () => {
      renderHome([FREE_COURSE])

      expect(screen.getByTestId('free-preview-card')).toBeTruthy()
      expect(screen.queryAllByTestId('catalog-card')).toHaveLength(0)
      expect(document.getElementById('courses')).toBeNull()
    })

    it('anchors the catalog with id="courses" so the hero CTA can scroll to it', () => {
      renderHome([PAID_COURSE])

      const section = document.getElementById('courses')
      expect(section).toBeTruthy()
      expect(section?.tagName).toBe('SECTION')
      expect(section?.querySelector('[data-testid="cards-section"]')).toBeTruthy()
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