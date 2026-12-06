// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'

vi.mock('server-only', () => ({}))
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))
vi.mock('@/app/lib/courses', () => ({
  fetchCourses: vi.fn(),
}))
vi.mock('@/app/lib/plans', () => ({
  fetchAllPlans: vi.fn(),
}))
vi.mock('@/app/lib/courseVideos', () => ({
  fetchCourseVideos: vi.fn(),
  fetchCourseProgress: vi.fn(),
}))
vi.mock('@/app/components/molecules/HeroCTA', () => ({
  default: ({ planId }: { planId: string | null }) => (
    <div data-testid="hero-cta" data-plan-id={planId ?? 'null'} />
  ),
}))
vi.mock('@/app/components/molecules/ErrorNotification', () => ({
  default: () => null,
}))
vi.mock('@/app/components/organisms/CourseCatalogCard', () => ({
  default: ({ plan }: { plan: { id: string; name: string } }) => (
    <div data-testid="catalog-card" data-plan-id={plan.id}>
      <span>{plan.name}</span>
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
import { fetchCourses } from '@/app/lib/courses'
import { fetchAllPlans } from '@/app/lib/plans'
import { fetchCourseVideos, fetchCourseProgress } from '@/app/lib/courseVideos'
import type { Course } from '@/app/types/course'
import type { Plan } from '@/app/types/plan'
import type { Video } from '@/app/types/video'
import Home from '@/app/page'

const MOCK_PLAN_FLUTTER: Plan = {
  id: 'plan-flutter',
  name: 'Flutters Online Training Programme',
  description: 'Master Flutter development',
  isFree: false,
  billingInterval: 'monthly',
  pricePence: 1999,
  isActive: true,
  thumbnail: null,
}

const MOCK_PLAN_EXTRA: Plan = {
  id: 'plan-extra',
  name: 'Advanced React Course',
  description: 'Deep dive into React',
  isFree: false,
  billingInterval: 'yearly',
  pricePence: 9900,
  isActive: true,
  thumbnail: null,
}

const MOCK_COURSE: Course = {
  id: 'plan-flutter',
  title: 'Flutters Online Training Programme',
  description: 'Master Flutter development',
  thumbnail: null,
  sortOrder: 0,
}

const EMPTY_COURSES = {
  courses: [],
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
    vi.mocked(fetchAllPlans).mockResolvedValue([MOCK_PLAN_FLUTTER])
    vi.mocked(fetchCourses).mockResolvedValue(EMPTY_COURSES)
    vi.mocked(fetchCourseVideos as (courseId: string) => Promise<Video[]>).mockResolvedValue([])
    vi.mocked(fetchCourseProgress).mockResolvedValue(null)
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

    it('passes the featured plan id to HeroCTA', async () => {
      render(await Home(makeSearchParams()))

      expect(screen.getByTestId('hero-cta').getAttribute('data-plan-id')).toBe('plan-flutter')
    })

    it('passes null to HeroCTA when there are no plans', async () => {
      vi.mocked(fetchAllPlans).mockResolvedValue([])

      render(await Home(makeSearchParams()))

      expect(screen.getByTestId('hero-cta').getAttribute('data-plan-id')).toBe('null')
    })

    it('prefers the plan named "Flutters Online Training Programme" as featured', async () => {
      vi.mocked(fetchAllPlans).mockResolvedValue([MOCK_PLAN_EXTRA, MOCK_PLAN_FLUTTER])

      render(await Home(makeSearchParams()))

      expect(screen.getByTestId('hero-cta').getAttribute('data-plan-id')).toBe('plan-flutter')
    })

    it('falls back to the first plan when the featured plan is not in the list', async () => {
      vi.mocked(fetchAllPlans).mockResolvedValue([MOCK_PLAN_EXTRA])

      render(await Home(makeSearchParams()))

      expect(screen.getByTestId('hero-cta').getAttribute('data-plan-id')).toBe('plan-extra')
    })

    it('shows the "Courses" catalog heading', async () => {
      render(await Home(makeSearchParams()))

      expect(screen.getByRole('heading', { name: /courses/i })).toBeTruthy()
    })

    it('renders a catalog card for every plan (all courses visible to everyone)', async () => {
      vi.mocked(fetchAllPlans).mockResolvedValue([MOCK_PLAN_FLUTTER, MOCK_PLAN_EXTRA])

      render(await Home(makeSearchParams()))

      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(2)
      expect(cards[0].getAttribute('data-plan-id')).toBe('plan-flutter')
      expect(cards[1].getAttribute('data-plan-id')).toBe('plan-extra')
    })

    it('does not show a "Courses" section when there are no plans', async () => {
      vi.mocked(fetchAllPlans).mockResolvedValue([])

      render(await Home(makeSearchParams()))

      expect(screen.queryByRole('heading', { name: /courses/i })).toBeNull()
    })

    it('does not show a "My Courses" heading', async () => {
      render(await Home(makeSearchParams()))

      expect(screen.queryByText('My Courses')).toBeNull()
    })

    it('does not call fetchCourses', async () => {
      render(await Home(makeSearchParams()))

      expect(fetchCourses).not.toHaveBeenCalled()
    })

    it('displays the brand name in the hero', async () => {
      render(await Home(makeSearchParams()))

      expect(screen.getByText('Catherine Idalia')).toBeTruthy()
    })
  })

  // ── State 2: Signed in, no active courses ──────────────────────────────────

  describe('when the user is signed in with no active subscriptions', () => {
    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-abc' } as never)
      vi.mocked(fetchCourses).mockResolvedValue(EMPTY_COURSES)
      vi.mocked(fetchAllPlans).mockResolvedValue([MOCK_PLAN_FLUTTER, MOCK_PLAN_EXTRA])
    })

    it('shows the "Browse courses" heading', async () => {
      render(await Home(makeSearchParams()))

      expect(await screen.findByRole('heading', { name: /browse courses/i })).toBeTruthy()
    })

    it('renders a catalog card for each available plan', async () => {
      render(await Home(makeSearchParams()))

      const cards = await screen.findAllByTestId('catalog-card')
      expect(cards).toHaveLength(2)
      expect(cards[0].getAttribute('data-plan-id')).toBe('plan-flutter')
    })

    it('does not render "Activate code" buttons on the home page', async () => {
      render(await Home(makeSearchParams()))

      await screen.findByRole('heading', { name: /browse courses/i })
      expect(screen.queryAllByText('Activate code')).toHaveLength(0)
    })

    it('renders only the heading when the plan list is empty', async () => {
      vi.mocked(fetchAllPlans).mockResolvedValue([])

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
      vi.mocked(fetchAllPlans).mockResolvedValue([MOCK_PLAN_FLUTTER, MOCK_PLAN_EXTRA])
    })

    it('shows the "My Courses" heading', async () => {
      render(await Home(makeSearchParams()))

      expect(await screen.findByRole('heading', { name: /my courses/i })).toBeTruthy()
    })

    it('renders the subscribed course title', async () => {
      render(await Home(makeSearchParams()))

      expect(await screen.findByText(MOCK_COURSE.title)).toBeTruthy()
    })

    it('shows "More courses" with catalog cards for plans the user is not subscribed to', async () => {
      render(await Home(makeSearchParams()))

      expect(await screen.findByRole('heading', { name: /more courses/i })).toBeTruthy()
      const cards = await screen.findAllByTestId('catalog-card')
      // Only plan-extra is available (plan-flutter is subscribed)
      expect(cards).toHaveLength(1)
      expect(cards[0].getAttribute('data-plan-id')).toBe('plan-extra')
    })

    it('does not show the already-subscribed plan in "More courses"', async () => {
      render(await Home(makeSearchParams()))

      const cards = await screen.findAllByTestId('catalog-card')
      expect(cards.every((c) => c.getAttribute('data-plan-id') !== 'plan-flutter')).toBe(true)
    })

    it('does not show "More courses" when all plans are subscribed', async () => {
      vi.mocked(fetchAllPlans).mockResolvedValue([MOCK_PLAN_FLUTTER])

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
      vi.mocked(fetchAllPlans).mockResolvedValue([MOCK_PLAN_FLUTTER])
    })

    it('falls back to the "no active courses" state and shows available plans', async () => {
      render(await Home(makeSearchParams()))

      expect(await screen.findByRole('heading', { name: /browse courses/i })).toBeTruthy()
    })
  })
})
