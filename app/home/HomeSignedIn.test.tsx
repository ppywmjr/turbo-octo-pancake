// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('server-only', () => ({}))

// Mock child components
vi.mock('@/app/components/organisms/CourseCard', () => ({
  default: ({
    course,
    progress,
  }: {
    course: { id: string; title: string }
    progress?: { watched: number; total: number } | null
  }) => (
    <div
      data-testid="course-card"
      data-course-id={course.id}
      data-progress={progress ? `${progress.watched}/${progress.total}` : 'none'}
    >
      <span>{course.title}</span>
    </div>
  ),
}))

vi.mock('@/app/components/organisms/CourseCatalogCard', () => ({
  default: ({ course }: { course: { id: string; title: string } }) => (
    <div data-testid="catalog-card" data-course-id={course.id}>
      <span>{course.title}</span>
    </div>
  ),
}))

vi.mock('@/app/components/molecules/ErrorNotification', () => ({
  default: ({ error }: { error: string | undefined }) =>
    error ? <div data-testid="error-notification" data-error={error}>Error: {error}</div> : null,
}))

vi.mock('@/app/components/templates/CardsSection', () => ({
  default: ({ title, cards }: { title: string; cards: React.ReactNode }) => (
    <section data-testid="cards-section">
      <h2>{title}</h2>
      <div data-testid="cards-section-children">{cards}</div>
    </section>
  ),
}))

vi.mock('@/app/components/templates/CenterLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main data-testid="center-layout">{children}</main>,
}))

import HomeSignedIn from '@/app/home/HomeSignedIn'
import type { Course, CourseWithProgress } from '@/app/types/course'

const MOCK_COURSE: Course = {
  id: 'course-uuid-flutter',
  title: 'Flutter Development',
  description: 'Master Flutter',
  thumbnail: null,
  sortOrder: 0,
  isFree: false,
  teaserVideo: null,
  plans: [
    {
      id: 'plan-uuid-flutter',
      name: 'Flutter Development',
      pricePence: 1999,
      billingInterval: 'monthly',
      isFree: false,
      isActive: true,
    },
  ],
}

const MOCK_COURSE_EXTRA: Course = {
  id: 'course-uuid-react',
  title: 'React Advanced',
  description: 'Advanced React',
  thumbnail: null,
  sortOrder: 1,
  isFree: false,
  teaserVideo: null,
  plans: [],
}

const EMPTY_COURSES: CourseWithProgress[] = []

const MOCK_COURSE_WITH_PROGRESS: CourseWithProgress = {
  course: MOCK_COURSE,
  progress: { watched: 1, total: 3 },
}

describe('HomeSignedIn', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  // ── State: No active courses (courses.length === 0) ───────────────────────

  describe('when the user has no active courses', () => {
    it('renders the "Browse courses" heading', () => {
      render(<HomeSignedIn courses={EMPTY_COURSES} moreCourses={[MOCK_COURSE]} errorCode={undefined} />)
      expect(screen.getByRole('heading', { name: /browse courses/i })).toBeTruthy()
    })

    it('renders a catalog card for each catalog course', () => {
      render(<HomeSignedIn courses={EMPTY_COURSES} moreCourses={[MOCK_COURSE, MOCK_COURSE_EXTRA]} errorCode={undefined} />)
      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(2)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-flutter')
      expect(cards[1].getAttribute('data-course-id')).toBe('course-uuid-react')
    })

    it('does not show a "My Courses" heading', () => {
      render(<HomeSignedIn courses={EMPTY_COURSES} moreCourses={[MOCK_COURSE]} errorCode={undefined} />)
      expect(screen.queryByRole('heading', { name: /my courses/i })).toBeNull()
    })

    it('does not show a "More courses" heading', () => {
      render(<HomeSignedIn courses={EMPTY_COURSES} moreCourses={[MOCK_COURSE]} errorCode={undefined} />)
      expect(screen.queryByRole('heading', { name: /more courses/i })).toBeNull()
    })

    it('renders the error notification when an error code is present', () => {
      render(<HomeSignedIn courses={EMPTY_COURSES} moreCourses={[MOCK_COURSE]} errorCode="unauthorized" />)
      expect(screen.getByTestId('error-notification')).toBeTruthy()
    })

    it('wraps content in CenterLayout', () => {
      render(<HomeSignedIn courses={EMPTY_COURSES} moreCourses={[MOCK_COURSE]} errorCode={undefined} />)
      expect(screen.getByTestId('center-layout')).toBeTruthy()
    })
  })

  // ── State: With active courses ─────────────────────────────────────────────

  describe('when the user has active courses', () => {
    it('renders the "My Courses" heading', () => {
      render(<HomeSignedIn courses={[MOCK_COURSE_WITH_PROGRESS]} moreCourses={[MOCK_COURSE_EXTRA]} errorCode={undefined} />)
      expect(screen.getByRole('heading', { name: /my courses/i })).toBeTruthy()
    })

    it('renders a course card for each enrolled course', () => {
      render(<HomeSignedIn courses={[MOCK_COURSE_WITH_PROGRESS]} moreCourses={[MOCK_COURSE_EXTRA]} errorCode={undefined} />)
      const cards = screen.getAllByTestId('course-card')
      expect(cards).toHaveLength(1)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-flutter')
    })

    it('passes video progress to the course card', () => {
      render(<HomeSignedIn courses={[MOCK_COURSE_WITH_PROGRESS]} moreCourses={[MOCK_COURSE_EXTRA]} errorCode={undefined} />)
      const card = screen.getByTestId('course-card')
      expect(card.getAttribute('data-progress')).toBe('1/3')
    })

    it('passes null progress through to the course card', () => {
      render(
        <HomeSignedIn
          courses={[{ course: MOCK_COURSE, progress: null }]}
          moreCourses={[]}
          errorCode={undefined}
        />,
      )
      const card = screen.getByTestId('course-card')
      expect(card.getAttribute('data-progress')).toBe('none')
    })

    it('renders the "More courses" heading with the not-enrolled catalog courses', () => {
      render(<HomeSignedIn courses={[MOCK_COURSE_WITH_PROGRESS]} moreCourses={[MOCK_COURSE_EXTRA]} errorCode={undefined} />)
      expect(screen.getByRole('heading', { name: /more courses/i })).toBeTruthy()
      const catalogCards = screen.getAllByTestId('catalog-card')
      expect(catalogCards).toHaveLength(1)
      expect(catalogCards[0].getAttribute('data-course-id')).toBe('course-uuid-react')
    })

    it('does not show "More courses" when there are no other courses', () => {
      render(<HomeSignedIn courses={[MOCK_COURSE_WITH_PROGRESS]} moreCourses={[]} errorCode={undefined} />)
      expect(screen.queryByRole('heading', { name: /more courses/i })).toBeNull()
    })

    it('renders the error notification when an error code is present', () => {
      render(<HomeSignedIn courses={[MOCK_COURSE_WITH_PROGRESS]} moreCourses={[]} errorCode="unauthorized" />)
      expect(screen.getByTestId('error-notification')).toBeTruthy()
    })
  })
})