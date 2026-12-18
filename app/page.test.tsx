// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'

vi.mock('server-only', () => ({}))
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))
vi.mock('@/app/lib/courses', () => ({
  fetchCourses: vi.fn(),
  fetchCatalog: vi.fn(),
}))
vi.mock('@/app/lib/courseVideos', () => ({
  fetchCourseVideos: vi.fn(),
  fetchCourseProgress: vi.fn(),
  fetchCourseSyllabus: vi.fn(),
}))
vi.mock('@/app/components/molecules/HeroCTA', () => ({
  default: () => <div data-testid="hero-cta" />,
}))
vi.mock('@/app/components/molecules/ErrorNotification', () => ({
  default: () => null,
}))
vi.mock('@/app/components/organisms/CourseCatalogCard', () => ({
  default: ({ course }: { course: { id: string; title: string } }) => (
    <div data-testid="catalog-card" data-course-id={course.id}>
      <span>{course.title}</span>
    </div>
  ),
}))
vi.mock('@/app/components/organisms/CourseCard', () => ({
  default: ({ course }: { course: { id: string; title: string } }) => (
    <div data-testid="course-card" data-course-id={course.id}>
      <span>{course.title}</span>
    </div>
  ),
}))
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}))

import { auth } from '@clerk/nextjs/server'
import { fetchCourses, fetchCatalog } from '@/app/lib/courses'
import { fetchCourseVideos, fetchCourseProgress, fetchCourseSyllabus } from '@/app/lib/courseVideos'
import type { Course, PlanSummary } from '@/app/types/course'
import type { Video } from '@/app/types/video'
import Home from '@/app/page'

const MOCK_PLAN_FLUTTER: PlanSummary = {
  id: 'plan-uuid-flutter',
  name: 'Flutters Online Training Programme',
  pricePence: 1999,
  billingInterval: 'monthly',
  isFree: false,
  isActive: true,
}

/** A course id that is deliberately NOT the plan id — ids are independent. */
const MOCK_COURSE: Course = {
  id: 'course-uuid-flutter',
  title: 'Flutters Online Training Programme',
  description: 'Master Flutter development',
  thumbnail: null,
  sortOrder: 0,
  isFree: false,
  teaserVideo: null,
  plans: [MOCK_PLAN_FLUTTER],
}

const MOCK_COURSE_EXTRA: Course = {
  id: 'course-uuid-extra',
  title: 'Advanced React Course',
  description: 'Deep dive into React',
  thumbnail: null,
  sortOrder: 1,
  isFree: false,
  teaserVideo: null,
  plans: [],
}

const EMPTY_CATALOG = {
  courses: [] as Course[],
  hasMore: false,
  total: 0,
  offset: 0,
  limit: 20,
}

function makeSearchParams(params: Record<string, string> = {}) {
  return { searchParams: Promise.resolve(params) }
}

describe('Home page', () => {
  beforeEach(() => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never)
    vi.mocked(fetchCatalog).mockResolvedValue({
      ...EMPTY_CATALOG,
      courses: [MOCK_COURSE],
      total: 1,
    })
    vi.mocked(fetchCourses).mockResolvedValue(EMPTY_CATALOG)
    vi.mocked(fetchCourseVideos as (courseId: string) => Promise<Video[]>).mockResolvedValue([])
    vi.mocked(fetchCourseProgress).mockResolvedValue(null)
    vi.mocked(fetchCourseSyllabus).mockResolvedValue([])
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  // ── State 1: Not signed in ─────────────────────────────────────────────────

  describe('when the user is not signed in', () => {
    it('renders the HeroCTA component', async () => {
      render(await Home(makeSearchParams()))

      expect(screen.getByTestId('hero-cta')).toBeTruthy()
    })

    it('renders without crashing when an error code is present in searchParams', async () => {
      render(await Home(makeSearchParams({ error: 'unauthorized' })))

      expect(screen.getByTestId('hero-cta')).toBeTruthy()
    })

    it('shows the "Courses" catalog heading', async () => {
      render(await Home(makeSearchParams()))

      expect(screen.getByRole('heading', { name: /courses/i })).toBeTruthy()
    })

    it('builds the catalog from GET /courses (never GET /plans or /me/courses)', async () => {
      render(await Home(makeSearchParams()))

      expect(fetchCatalog).toHaveBeenCalled()
      expect(fetchCourses).not.toHaveBeenCalled()
    })

    it('fetches the free course syllabus so a single-video course can link straight to its watch page', async () => {
      vi.mocked(fetchCatalog).mockResolvedValue({
        ...EMPTY_CATALOG,
        courses: [{ ...MOCK_COURSE, isFree: true }],
        total: 1,
      })

      render(await Home(makeSearchParams()))

      expect(fetchCourseSyllabus).toHaveBeenCalledWith('course-uuid-flutter')
    })

    it('renders a catalog card for every course (all courses visible to everyone)', async () => {
      vi.mocked(fetchCatalog).mockResolvedValue({
        ...EMPTY_CATALOG,
        courses: [MOCK_COURSE, MOCK_COURSE_EXTRA],
        total: 2,
      })

      render(await Home(makeSearchParams()))

      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(2)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-flutter')
      expect(cards[1].getAttribute('data-course-id')).toBe('course-uuid-extra')
    })

    it('does not show a "Courses" section when the catalog is empty', async () => {
      vi.mocked(fetchCatalog).mockResolvedValue(EMPTY_CATALOG)

      render(await Home(makeSearchParams()))

      expect(screen.queryByRole('heading', { name: /courses/i })).toBeNull()
    })

    it('does not show a "My Courses" heading', async () => {
      render(await Home(makeSearchParams()))

      expect(screen.queryByText('My Courses')).toBeNull()
    })

    it('does not show the brand hero heading or tagline', async () => {
      render(await Home(makeSearchParams()))

      expect(screen.queryByText('Catherine Idalia')).toBeNull()
      expect(screen.queryByText('online dance courses')).toBeNull()
    })
  })

  // ── State 2: Signed in, no active courses ──────────────────────────────────

  describe('when the user is signed in with no active subscriptions', () => {
    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-abc' } as never)
      vi.mocked(fetchCourses).mockResolvedValue(EMPTY_CATALOG)
      vi.mocked(fetchCatalog).mockResolvedValue({
        ...EMPTY_CATALOG,
        courses: [MOCK_COURSE, MOCK_COURSE_EXTRA],
        total: 2,
      })
    })

    it('shows the "Browse courses" heading', async () => {
      render(await Home(makeSearchParams()))

      expect(await screen.findByRole('heading', { name: /browse courses/i })).toBeTruthy()
    })

    it('renders a catalog card for each catalog course', async () => {
      render(await Home(makeSearchParams()))

      const cards = await screen.findAllByTestId('catalog-card')
      expect(cards).toHaveLength(2)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-flutter')
    })

    it('derives subscription state from GET /me/courses', async () => {
      render(await Home(makeSearchParams()))

      await screen.findByRole('heading', { name: /browse courses/i })
      expect(fetchCourses).toHaveBeenCalled()
    })

    it('does not render "Have a code?" buttons on the home page', async () => {
      render(await Home(makeSearchParams()))

      await screen.findByRole('heading', { name: /browse courses/i })
      expect(screen.queryAllByText('Have a code?')).toHaveLength(0)
    })

    it('renders only the heading when the catalog is empty', async () => {
      vi.mocked(fetchCatalog).mockResolvedValue(EMPTY_CATALOG)

      render(await Home(makeSearchParams()))

      expect(await screen.findByRole('heading', { name: /browse courses/i })).toBeTruthy()
      expect(screen.queryByTestId('catalog-card')).toBeNull()
    })

    it('does not show a "My Courses" heading', async () => {
      render(await Home(makeSearchParams()))

      await waitFor(() => {
        expect(screen.queryByText('My Courses')).toBeNull()
      })
    })
  })

  // ── State 3: Signed in with active courses ─────────────────────────────────

  describe('when the user is signed in with active subscriptions', () => {
    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-abc' } as never)
      vi.mocked(fetchCourses).mockResolvedValue({
        courses: [MOCK_COURSE],
        hasMore: false,
        total: 1,
        offset: 0,
        limit: 20,
      })
      vi.mocked(fetchCatalog).mockResolvedValue({
        ...EMPTY_CATALOG,
        courses: [MOCK_COURSE, MOCK_COURSE_EXTRA],
        total: 2,
      })
    })

    it('shows the "My Courses" heading', async () => {
      render(await Home(makeSearchParams()))

      expect(await screen.findByRole('heading', { name: /my courses/i })).toBeTruthy()
    })

    it('renders the subscribed course title', async () => {
      render(await Home(makeSearchParams()))

      expect(await screen.findByText(MOCK_COURSE.title))
    })

    it('shows "More courses" with catalog cards for courses the user is not subscribed to', async () => {
      render(await Home(makeSearchParams()))

      expect(await screen.findByRole('heading', { name: /more courses/i })).toBeTruthy()
      const cards = await screen.findAllByTestId('catalog-card')
      // Only course-extra is available (the flutter course is subscribed)
      expect(cards).toHaveLength(1)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-extra')
    })

    it('does not show the already-subscribed course in "More courses"', async () => {
      render(await Home(makeSearchParams()))

      const cards = await screen.findAllByTestId('catalog-card')
      expect(cards.every((c) => c.getAttribute('data-course-id') !== 'course-uuid-flutter')).toBe(true)
    })

    it('does not show "More courses" when the user is subscribed to every catalog course', async () => {
      vi.mocked(fetchCourses).mockResolvedValue({
        courses: [MOCK_COURSE, MOCK_COURSE_EXTRA],
        hasMore: false,
        total: 2,
        offset: 0,
        limit: 20,
      })

      render(await Home(makeSearchParams()))

      await waitFor(() => {
        expect(screen.queryByText('More courses')).toBeNull()
      })
    })
  })

  // ── fetchCourses error recovery ────────────────────────────────────────────

  describe('when fetchCourses rejects', () => {
    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-abc' } as never)
      vi.mocked(fetchCourses).mockRejectedValue(new Error('Service unavailable'))
      vi.mocked(fetchCatalog).mockResolvedValue({
        ...EMPTY_CATALOG,
        courses: [MOCK_COURSE],
        total: 1,
      })
    })

    it('falls back to the "no active courses" state and shows the catalog', async () => {
      render(await Home(makeSearchParams()))

      expect(await screen.findByRole('heading', { name: /browse courses/i })).toBeTruthy()
    })
  })

  // ── fetchCatalog error recovery ──────────────────────────────────────────────

  describe('when the catalog fetch fails', () => {
    it('falls back to an empty catalog when signed out', async () => {
      vi.mocked(fetchCatalog).mockRejectedValue(new Error('Service unavailable'))

      render(await Home(makeSearchParams()))

      expect(screen.getByTestId('hero-cta')).toBeTruthy()
      expect(screen.queryByRole('heading', { name: /courses/i })).toBeNull()
      expect(screen.queryByTestId('catalog-card')).toBeNull()
    })

    it('falls back to an empty catalog when signed in', async () => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-abc' } as never)
      vi.mocked(fetchCatalog).mockRejectedValue(new Error('Service unavailable'))

      render(await Home(makeSearchParams()))

      expect(await screen.findByRole('heading', { name: /browse courses/i })).toBeTruthy()
      expect(screen.queryByTestId('catalog-card')).toBeNull()
    })
  })
})