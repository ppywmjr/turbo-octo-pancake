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
vi.mock('@/app/lib/courses', () => ({
  fetchCourse: vi.fn(),
  fetchCatalog: vi.fn(),
  fetchCourses: vi.fn(),
}))
vi.mock('@/app/lib/courseVideos', () => ({
  fetchCourseVideos: vi.fn(),
  fetchPublicCourseVideo: vi.fn(),
}))
vi.mock('@/app/components/organisms/YoutubePlayer', () => ({
  default: ({
    videoId,
    ytVideoId,
    trackProgress,
  }: {
    videoId: string
    ytVideoId: string
    trackProgress?: boolean
  }) => (
    <div
      data-testid="youtube-player"
      data-video-id={videoId}
      data-yt-video-id={ytVideoId}
      data-track-progress={String(trackProgress ?? true)}
    />
  ),
}))

vi.mock('@/app/components/organisms/CourseCatalogCard', () => ({
  default: ({ course }: { course: { id: string; title: string } }) => (
    <div data-testid="catalog-card" data-course-id={course.id}>
      <span>{course.title}</span>
    </div>
  ),
}))

import { auth } from '@clerk/nextjs/server'
import { fetchCourse, fetchCatalog, fetchCourses } from '@/app/lib/courses'
import { fetchCourseVideos, fetchPublicCourseVideo } from '@/app/lib/courseVideos'
import CourseVideoPage from '@/app/courses/[id]/videos/[videoId]/page'
import type { Course, PlanSummary } from '@/app/types/course'
import type { Video } from '@/app/types/video'

const COURSE_ID = 'course-uuid-ballet'
const VIDEO_ID = 'vid-1'
const OTHER_VIDEO_ID = 'vid-2'

const MOCK_VIDEO: Video = {
  id: VIDEO_ID,
  title: 'Week 1 — Posture & Alignment',
  url: 'https://www.youtube.com/watch?v=abc123',
  thumbnail: 'https://example.com/vid-1.jpg',
  watched: false,
  progressSecs: 0,
}

const TEASER = {
  id: VIDEO_ID,
  title: MOCK_VIDEO.title,
  url: MOCK_VIDEO.url,
  thumbnail: MOCK_VIDEO.thumbnail,
}

const PAID_COURSE: Course = {
  id: COURSE_ID,
  title: 'Ballet Foundations',
  description: null,
  thumbnail: null,
  sortOrder: 0,
  isFree: false,
  teaserVideo: TEASER,
  plans: [],
}

const FREE_COURSE: Course = {
  ...PAID_COURSE,
  isFree: true,
  teaserVideo: null,
}

const PAID_PLAN: PlanSummary = {
  id: 'plan-uuid-paid',
  name: 'Ballet Monthly',
  pricePence: 1999,
  billingInterval: 'monthly',
  isFree: false,
  isActive: true,
}

const ACTIVATION_CODE_ONLY_PLAN: PlanSummary = {
  id: 'plan-uuid-code',
  name: 'Invite only',
  pricePence: null,
  billingInterval: null,
  isFree: false,
  isActive: true,
}

const FREE_PLAN: PlanSummary = {
  id: 'plan-uuid-free',
  name: 'Free Starter',
  pricePence: null,
  billingInterval: null,
  isFree: true,
  isActive: true,
}

/** A course payable by subscription card — the only kind "Learn more" lists. */
const PAYABLE_COURSE: Course = {
  ...FREE_COURSE,
  id: 'course-uuid-payable',
  title: 'Payable Course',
  plans: [PAID_PLAN],
}

const EMPTY_CATALOG = { courses: [] as Course[], hasMore: false, total: 0, offset: 0, limit: 20 }

function makeParams(videoId = VIDEO_ID) {
  return { params: Promise.resolve({ id: COURSE_ID, videoId }) }
}

function player() {
  return screen.getByTestId('youtube-player')
}

describe('Course video page (watch)', () => {
  beforeEach(() => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never)
    vi.mocked(fetchCourse).mockResolvedValue(PAID_COURSE)
    vi.mocked(fetchPublicCourseVideo).mockResolvedValue({ status: 'ok', video: MOCK_VIDEO })
    vi.mocked(fetchCourseVideos).mockResolvedValue({ ...MOCK_VIDEO, progressSecs: 42 } as never)
    vi.mocked(fetchCatalog).mockResolvedValue(EMPTY_CATALOG)
    vi.mocked(fetchCourses).mockResolvedValue(EMPTY_CATALOG)
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  describe('signed out — teaser video', () => {
    it('plays the teaser through the public endpoint without a token', async () => {
      render(await CourseVideoPage(makeParams()))

      expect(fetchPublicCourseVideo).toHaveBeenCalledWith(COURSE_ID, VIDEO_ID)
      expect(fetchCourseVideos).not.toHaveBeenCalled()
      expect(player().getAttribute('data-yt-video-id')).toBe('abc123')
    })

    it('does not track progress for free viewing', async () => {
      render(await CourseVideoPage(makeParams()))

      expect(player().getAttribute('data-track-progress')).toBe('false')
    })

    it('shows the unlock CTA pointing at the course page', async () => {
      render(await CourseVideoPage(makeParams()))

      expect(screen.getByText(/this is a free preview/i)).toBeTruthy()
      const cta = screen.getByRole('link', { name: /see course & pricing/i })
      expect(cta.getAttribute('href')).toBe(`/courses/${COURSE_ID}`)
    })

    it('renders the course and video title', async () => {
      render(await CourseVideoPage(makeParams()))

      expect(
        screen.getByRole('heading', {
          name: `Ballet Foundations - ${MOCK_VIDEO.title}`,
        }),
      ).toBeTruthy()
    })
  })

  describe('signed out — locked video', () => {
    it('redirects to the course detail page on 403', async () => {
      vi.mocked(fetchPublicCourseVideo).mockResolvedValue({ status: 'forbidden' })

      await expect(CourseVideoPage(makeParams(OTHER_VIDEO_ID))).rejects.toThrow('NEXT_REDIRECT')

      expect(mockRedirect).toHaveBeenCalledWith(`/courses/${COURSE_ID}`)
    })

    it('shows not-found when the public endpoint 404s', async () => {
      vi.mocked(fetchPublicCourseVideo).mockResolvedValue({ status: 'not_found' })

      render(await CourseVideoPage(makeParams(OTHER_VIDEO_ID)))

      expect(screen.getByText('Video not found.')).toBeTruthy()
      expect(screen.queryByTestId('youtube-player')).toBeNull()
    })

    it('shows a failure message when the public fetch throws', async () => {
      vi.mocked(fetchPublicCourseVideo).mockRejectedValue(new Error('Network failure'))

      render(await CourseVideoPage(makeParams()))

      expect(screen.getByText(/failed to load video/i)).toBeTruthy()
    })
  })

  describe('signed out — free course', () => {
    it('plays without the unlock CTA', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)

      render(await CourseVideoPage(makeParams()))

      expect(fetchPublicCourseVideo).toHaveBeenCalledWith(COURSE_ID, VIDEO_ID)
      expect(player()).toBeTruthy()
      expect(screen.queryByText(/this is a free preview/i)).toBeNull()
      expect(screen.queryByRole('link', { name: /see course & pricing/i })).toBeNull()
    })
  })

  describe('signed out — free course "Learn more" catalog', () => {
    beforeEach(() => {
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)
    })

    it('lists only courses with a payable subscription plan', async () => {
      vi.mocked(fetchCatalog).mockResolvedValue({
        ...EMPTY_CATALOG,
        courses: [
          PAYABLE_COURSE,
          {
            ...FREE_COURSE,
            id: 'course-uuid-code-only',
            title: 'Invite Only Course',
            plans: [ACTIVATION_CODE_ONLY_PLAN],
          },
          {
            ...FREE_COURSE,
            id: 'course-uuid-free-plan',
            title: 'Free Plan Course',
            plans: [FREE_PLAN],
          },
          { ...FREE_COURSE, id: 'course-uuid-no-plans', title: 'No Plans Course' },
        ],
        total: 4,
      })

      render(await CourseVideoPage(makeParams()))

      expect(screen.getByRole('heading', { name: 'Learn more' })).toBeTruthy()
      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(1)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-payable')
      // Signed out: no ownership lookup is attempted.
      expect(fetchCourses).not.toHaveBeenCalled()
    })

    it('hides the section when no course is payable', async () => {
      vi.mocked(fetchCatalog).mockResolvedValue({
        ...EMPTY_CATALOG,
        courses: [
          {
            ...FREE_COURSE,
            id: 'course-uuid-code-only',
            title: 'Invite Only Course',
            plans: [ACTIVATION_CODE_ONLY_PLAN],
          },
        ],
        total: 1,
      })

      render(await CourseVideoPage(makeParams()))

      expect(screen.queryByRole('heading', { name: 'Learn more' })).toBeNull()
      expect(screen.queryAllByTestId('catalog-card')).toHaveLength(0)
    })

    it('hides the section when the catalog fetch fails', async () => {
      vi.mocked(fetchCatalog).mockRejectedValue(new Error('Service unavailable'))

      render(await CourseVideoPage(makeParams()))

      expect(player()).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Learn more' })).toBeNull()
    })

    it('is not shown for a paid course\'s teaser video', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(PAID_COURSE)

      render(await CourseVideoPage(makeParams()))

      expect(fetchCatalog).not.toHaveBeenCalled()
      expect(screen.queryByRole('heading', { name: 'Learn more' })).toBeNull()
      expect(screen.getByText(/this is a free preview/i)).toBeTruthy()
    })

    it('is not shown for subscription videos', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(PAID_COURSE)

      render(await CourseVideoPage(makeParams(OTHER_VIDEO_ID)))

      expect(fetchCatalog).not.toHaveBeenCalled()
      expect(screen.queryByRole('heading', { name: 'Learn more' })).toBeNull()
    })
  })

  describe('signed in — free course "Learn more" catalog', () => {
    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-1' } as never)
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)
    })

    it('shows the same section, minus the current and owned courses', async () => {
      vi.mocked(fetchCatalog).mockResolvedValue({
        ...EMPTY_CATALOG,
        courses: [
          PAYABLE_COURSE,
          {
            ...FREE_COURSE,
            id: 'course-uuid-owned',
            title: 'Owned Course',
            plans: [PAID_PLAN],
          },
          {
            ...FREE_COURSE,
            id: COURSE_ID,
            title: 'This Free Course',
            plans: [PAID_PLAN],
          },
        ],
        total: 3,
      })
      vi.mocked(fetchCourses).mockResolvedValue({
        ...EMPTY_CATALOG,
        courses: [
          {
            ...FREE_COURSE,
            id: 'course-uuid-owned',
            title: 'Owned Course',
            plans: [PAID_PLAN],
          },
        ],
        total: 1,
      })

      render(await CourseVideoPage(makeParams()))

      expect(screen.getByRole('heading', { name: 'Learn more' })).toBeTruthy()
      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(1)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-payable')
    })

    it('still lists payable courses when the ownership lookup fails', async () => {
      vi.mocked(fetchCatalog).mockResolvedValue({
        ...EMPTY_CATALOG,
        courses: [PAYABLE_COURSE],
        total: 1,
      })
      vi.mocked(fetchCourses).mockRejectedValue(new Error('Service unavailable'))

      render(await CourseVideoPage(makeParams()))

      expect(screen.getByRole('heading', { name: 'Learn more' })).toBeTruthy()
      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(1)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-payable')
    })
  })

  describe('signed in', () => {
    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-1' } as never)
    })

    it('uses the authenticated flow with progress for a subscription video', async () => {
      render(await CourseVideoPage(makeParams(OTHER_VIDEO_ID)))

      expect(fetchCourseVideos).toHaveBeenCalledWith(COURSE_ID, OTHER_VIDEO_ID)
      expect(fetchPublicCourseVideo).not.toHaveBeenCalled()
      expect(player().getAttribute('data-track-progress')).toBe('true')
      expect(screen.queryByText(/this is a free preview/i)).toBeNull()
    })

    it('redirects to the unauthorized error page when the /me flow 401s', async () => {
      vi.mocked(fetchCourseVideos).mockRejectedValue(new Error('Course videos API responded with 401'))

      await expect(CourseVideoPage(makeParams(OTHER_VIDEO_ID))).rejects.toThrow('NEXT_REDIRECT')

      expect(mockRedirect).toHaveBeenCalledWith('/?error=unauthorized')
    })

    it('shows not-found when the authenticated flow finds no video', async () => {
      vi.mocked(fetchCourseVideos).mockResolvedValue(null as never)

      render(await CourseVideoPage(makeParams(OTHER_VIDEO_ID)))

      expect(screen.getByText('Video not found.')).toBeTruthy()
    })

    it('watches a teaser through the public flow even when signed in', async () => {
      render(await CourseVideoPage(makeParams()))

      expect(fetchPublicCourseVideo).toHaveBeenCalledWith(COURSE_ID, VIDEO_ID)
      expect(fetchCourseVideos).not.toHaveBeenCalled()
      expect(player().getAttribute('data-track-progress')).toBe('false')
      expect(screen.getByText(/this is a free preview/i)).toBeTruthy()
    })
  })

  describe('non-YouTube video', () => {
    it('renders the embed fallback instead of the player', async () => {
      vi.mocked(fetchPublicCourseVideo).mockResolvedValue({
        status: 'ok',
        video: { ...MOCK_VIDEO, url: 'https://example.com/video.mp4' },
      })

      render(await CourseVideoPage(makeParams()))

      expect(screen.queryByTestId('youtube-player')).toBeNull()
      expect(screen.getByText(/unable to embed this video/i)).toBeTruthy()
    })
  })
})