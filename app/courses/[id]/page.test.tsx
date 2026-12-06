// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('server-only', () => ({}))
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

const { mockRedirect } = vi.hoisted(() => ({
  mockRedirect: vi.fn(() => {
    throw new Error('NEXT_REDIRECT')
  }),
}))
vi.mock('next/navigation', () => ({
  redirect: mockRedirect,
}))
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

vi.mock('@/app/lib/plans', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/lib/plans')>()
  return {
    ...actual,
    fetchPlanById: vi.fn(),
  }
})
vi.mock('@/app/lib/courses', () => ({
  fetchCourses: vi.fn(),
}))
vi.mock('@/app/lib/courseVideos', () => ({
  fetchCourseVideos: vi.fn(),
  fetchCourseSyllabus: vi.fn(),
}))
vi.mock('@/app/components/molecules/SubscribeActions', () => ({
  default: ({ planId, isSignedIn }: { planId: string; isSignedIn: boolean }) => (
    <div data-testid="subscribe-actions" data-plan-id={planId} data-signed-in={String(isSignedIn)} />
  ),
}))

import { auth } from '@clerk/nextjs/server'
import { fetchPlanById } from '@/app/lib/plans'
import { fetchCourses } from '@/app/lib/courses'
import { fetchCourseVideos, fetchCourseSyllabus } from '@/app/lib/courseVideos'
import CourseDetailPage from '@/app/courses/[id]/page'
import type { Plan } from '@/app/types/plan'
import type { Course } from '@/app/types/course'
import type { Video } from '@/app/types/video'

const MOCK_PLAN: Plan = {
  id: 'plan-ballet',
  name: 'Ballet Foundations',
  description: 'Build your classical technique from the ground up.',
  isFree: false,
  billingInterval: 'monthly',
  pricePence: 1999,
  isActive: true,
  thumbnail: null,
}

const MOCK_FREE_PLAN: Plan = {
  id: 'plan-free',
  name: 'Free Starter Plan',
  description: 'A free plan to explore the platform.',
  isFree: true,
  billingInterval: null,
  pricePence: null,
  isActive: true,
  thumbnail: null,
}

const MOCK_COURSE: Course = {
  id: 'plan-ballet',
  title: 'Ballet Foundations',
  description: 'Build your classical technique from the ground up.',
  thumbnail: null,
  sortOrder: 0,
}

const MOCK_VIDEOS: Video[] = [
  {
    id: 'vid-1',
    title: 'Week 1 — Posture & Alignment',
    url: 'https://www.youtube.com/watch?v=vid-1',
    thumbnail: 'https://example.com/vid-1.jpg',
    watched: true,
    progressSecs: 0,
  },
  {
    id: 'vid-2',
    title: 'Week 2 — Plié & Relevé',
    url: 'https://www.youtube.com/watch?v=vid-2',
    thumbnail: 'https://example.com/vid-2.jpg',
    watched: false,
    progressSecs: 45,
  },
  {
    id: 'vid-3',
    title: 'Week 3 — Port de Bras',
    url: 'https://www.youtube.com/watch?v=vid-3',
    thumbnail: 'https://example.com/vid-3.jpg',
    watched: false,
    progressSecs: 0,
  },
]

function makeParams(id = 'plan-ballet') {
  return { params: Promise.resolve({ id }) }
}

describe('Course detail page', () => {
  beforeEach(() => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never)
    vi.mocked(fetchPlanById).mockResolvedValue(MOCK_PLAN)
    vi.mocked(fetchCourses).mockResolvedValue({
      courses: [],
      hasMore: false,
      total: 0,
      offset: 0,
      limit: 20,
    })
    vi.mocked(fetchCourseVideos as (courseId: string) => Promise<Video[]>).mockResolvedValue(MOCK_VIDEOS)
    vi.mocked(fetchCourseSyllabus).mockResolvedValue(MOCK_VIDEOS)
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  // ── Plan lookup ────────────────────────────────────────────────────────────

  describe('plan lookup', () => {
    it('redirects to home with plan_not_found when the plan does not exist', async () => {
      vi.mocked(fetchPlanById).mockResolvedValue(null)

      await expect(CourseDetailPage(makeParams('nope'))).rejects.toThrow('NEXT_REDIRECT')
      expect(mockRedirect).toHaveBeenCalledWith('/?error=plan_not_found')
    })
  })

  // ── Not enrolled (signed out) ──────────────────────────────────────────────

  describe('when signed out (not enrolled)', () => {
    it('renders the course name and description', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByRole('heading', { name: MOCK_PLAN.name })).toBeTruthy()
      expect(screen.getByText(MOCK_PLAN.description!)).toBeTruthy()
    })

    it('renders the "Course" page label', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('Course')).toBeTruthy()
    })

    it('renders the formatted price', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('£19.99 / month')).toBeTruthy()
    })

    it('renders the billing info', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('Billed per month')).toBeTruthy()
    })

    it('renders the subscribe actions as signed out', async () => {
      render(await CourseDetailPage(makeParams()))

      const actions = screen.getByTestId('subscribe-actions')
      expect(actions.getAttribute('data-plan-id')).toBe('plan-ballet')
      expect(actions.getAttribute('data-signed-in')).toBe('false')
    })

    it('renders a locked syllabus (titles, no video links)', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByRole('heading', { name: /what you'll learn/i })).toBeTruthy()
      expect(screen.getByText('Week 1 — Posture & Alignment')).toBeTruthy()
      // Locked: no links to the video pages
      expect(screen.queryByRole('link', { name: /week 1/i })).toBeNull()
    })

    it('does not fetch the user\'s courses when signed out', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(fetchCourses).not.toHaveBeenCalled()
    })

    it('does not show "Continue" or "View all videos" actions', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByRole('link', { name: /continue/i })).toBeNull()
      expect(screen.queryByRole('link', { name: /view all videos/i })).toBeNull()
    })

    it('hides the syllabus section when there are no lessons', async () => {
      vi.mocked(fetchCourseSyllabus).mockResolvedValue([])

      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByRole('heading', { name: /what you'll learn/i })).toBeNull()
    })

    it('hides the syllabus section when the syllabus fetch fails', async () => {
      vi.mocked(fetchCourseSyllabus).mockRejectedValue(new Error('Service unavailable'))

      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByRole('heading', { name: /what you'll learn/i })).toBeNull()
    })

    it('renders "Free" and no billing info for a free plan', async () => {
      vi.mocked(fetchPlanById).mockResolvedValue(MOCK_FREE_PLAN)

      render(await CourseDetailPage(makeParams('plan-free')))

      expect(screen.getByText('Free')).toBeTruthy()
      expect(screen.queryByText(/billed per/i)).toBeNull()
    })
  })

  // ── Not enrolled (signed in) ───────────────────────────────────────────────

  describe('when signed in but not enrolled', () => {
    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-1' } as never)
      vi.mocked(fetchCourses).mockResolvedValue({
        courses: [MOCK_COURSE],
        hasMore: false,
        total: 1,
        offset: 0,
        limit: 20,
      })
    })

    it('renders the subscribe actions as signed in when the course is not enrolled', async () => {
      // User is enrolled in a different course
      vi.mocked(fetchCourses).mockResolvedValue({
        courses: [{ ...MOCK_COURSE, id: 'plan-other' }],
        hasMore: false,
        total: 1,
        offset: 0,
        limit: 20,
      })

      render(await CourseDetailPage(makeParams()))

      const actions = screen.getByTestId('subscribe-actions')
      expect(actions.getAttribute('data-signed-in')).toBe('true')
    })

    it('renders a locked syllabus', async () => {
      vi.mocked(fetchCourses).mockResolvedValue({
        courses: [{ ...MOCK_COURSE, id: 'plan-other' }],
        hasMore: false,
        total: 1,
        offset: 0,
        limit: 20,
      })

      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('Week 1 — Posture & Alignment')).toBeTruthy()
      expect(screen.queryByRole('link', { name: /week 1/i })).toBeNull()
    })

    it('treats the user as not enrolled when the courses fetch fails', async () => {
      vi.mocked(fetchCourses).mockRejectedValue(new Error('Service unavailable'))

      render(await CourseDetailPage(makeParams()))

      const actions = screen.getByTestId('subscribe-actions')
      expect(actions.getAttribute('data-signed-in')).toBe('true')
    })
  })

  // ── Enrolled ───────────────────────────────────────────────────────────────

  describe('when enrolled', () => {
    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-1' } as never)
      vi.mocked(fetchCourses).mockResolvedValue({
        courses: [MOCK_COURSE],
        hasMore: false,
        total: 1,
        offset: 0,
        limit: 20,
      })
    })

    it('does not render the subscribe actions', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByTestId('subscribe-actions')).toBeNull()
    })

    it('does not render the price', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByText('£19.99 / month')).toBeNull()
    })

    it('renders a "Continue" link to the next unwatched video', async () => {
      render(await CourseDetailPage(makeParams()))

      const continueLink = screen.getByRole('link', { name: /continue/i })
      expect(continueLink.getAttribute('href')).toBe('/courses/plan-ballet/videos/vid-2')
    })

    it('renders a "View all videos" link to the videos page', async () => {
      render(await CourseDetailPage(makeParams()))

      const link = screen.getByRole('link', { name: /view all videos/i })
      expect(link.getAttribute('href')).toBe('/courses/plan-ballet/videos')
    })

    it('links "Continue" to the first video when all videos are watched', async () => {
      vi.mocked(fetchCourseVideos as (courseId: string) => Promise<Video[]>).mockResolvedValue(
        MOCK_VIDEOS.map((v) => ({ ...v, watched: true })),
      )

      render(await CourseDetailPage(makeParams()))

      const continueLink = screen.getByRole('link', { name: /continue/i })
      expect(continueLink.getAttribute('href')).toBe('/courses/plan-ballet/videos/vid-1')
    })

    it('renders the full syllabus with links to each video', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByRole('heading', { name: /what you'll learn/i })).toBeTruthy()
      const link = screen.getByRole('link', { name: /week 2/i })
      expect(link.getAttribute('href')).toBe('/courses/plan-ballet/videos/vid-2')
    })

    it('shows Watched and In Progress badges in the syllabus', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('Watched')).toBeTruthy()
      expect(screen.getByText('In Progress')).toBeTruthy()
    })

    it('shows a message when the enrolled course has no videos', async () => {
      vi.mocked(fetchCourseVideos as (courseId: string) => Promise<Video[]>).mockResolvedValue([])

      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText(/no videos found for this course/i)).toBeTruthy()
      expect(screen.queryByRole('link', { name: /continue/i })).toBeNull()
    })

    it('still shows "View all videos" when the videos fetch fails', async () => {
      vi.mocked(fetchCourseVideos as (courseId: string) => Promise<Video[]>).mockRejectedValue(
        new Error('Service unavailable'),
      )

      render(await CourseDetailPage(makeParams()))

      expect(screen.getByRole('link', { name: /view all videos/i })).toBeTruthy()
      expect(screen.queryByRole('link', { name: /continue/i })).toBeNull()
    })
  })
})
