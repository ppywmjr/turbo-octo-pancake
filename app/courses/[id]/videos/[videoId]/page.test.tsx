// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'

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
  fetchSuggestedCourses: vi.fn(),
}))
vi.mock('@/app/lib/courseVideos', () => ({
  fetchCourseVideos: vi.fn(),
  fetchCourseSyllabus: vi.fn(),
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
import { fetchCourse, fetchSuggestedCourses } from '@/app/lib/courses'
import {
  fetchCourseVideos,
  fetchCourseSyllabus,
  fetchPublicCourseVideo,
} from '@/app/lib/courseVideos'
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

/** A course payable by subscription card — the only kind the suggestions list. */
const PAYABLE_COURSE: Course = {
  ...FREE_COURSE,
  id: 'course-uuid-payable',
  title: 'Payable Course',
  plans: [PAID_PLAN],
}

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
    vi.mocked(fetchSuggestedCourses).mockResolvedValue([])
    vi.mocked(fetchCourseSyllabus).mockResolvedValue([])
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

  describe('signed out — "Find your next course" band', () => {
    beforeEach(() => {
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)
    })

    it('renders the suggested courses below the player', async () => {
      vi.mocked(fetchSuggestedCourses).mockResolvedValue([PAYABLE_COURSE])

      render(await CourseVideoPage(makeParams()))

      expect(screen.getByRole('heading', { name: 'Find your next course' })).toBeTruthy()
      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(1)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-payable')
    })

    it('excludes the current course and skips the ownership lookup when signed out', async () => {
      render(await CourseVideoPage(makeParams()))

      expect(fetchSuggestedCourses).toHaveBeenCalledWith({
        excludeCourseId: COURSE_ID,
        userId: null,
      })
    })

    it('hides the band when there are no suggestions', async () => {
      render(await CourseVideoPage(makeParams()))

      expect(screen.queryByRole('heading', { name: 'Find your next course' })).toBeNull()
      expect(screen.queryAllByTestId('catalog-card')).toHaveLength(0)
    })

    it('hides the band when the suggestion fetch fails', async () => {
      vi.mocked(fetchSuggestedCourses).mockRejectedValue(new Error('Service unavailable'))

      render(await CourseVideoPage(makeParams()))

      expect(player()).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Find your next course' })).toBeNull()
    })

    it('also shows the band on a paid course\'s teaser video', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(PAID_COURSE)
      vi.mocked(fetchSuggestedCourses).mockResolvedValue([PAYABLE_COURSE])

      render(await CourseVideoPage(makeParams()))

      expect(screen.getByRole('heading', { name: 'Find your next course' })).toBeTruthy()
      expect(screen.getByText(/this is a free preview/i)).toBeTruthy()
    })
  })

  describe('signed in — "Find your next course" band', () => {
    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-1' } as never)
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)
      vi.mocked(fetchSuggestedCourses).mockResolvedValue([PAYABLE_COURSE])
    })

    it('passes the viewer id so owned courses are excluded upstream', async () => {
      render(await CourseVideoPage(makeParams()))

      expect(fetchSuggestedCourses).toHaveBeenCalledWith({
        excludeCourseId: COURSE_ID,
        userId: 'user-1',
      })
      expect(screen.getByRole('heading', { name: 'Find your next course' })).toBeTruthy()
      const cards = screen.getAllByTestId('catalog-card')
      expect(cards).toHaveLength(1)
      expect(cards[0].getAttribute('data-course-id')).toBe('course-uuid-payable')
    })
  })

  describe('previous/next video navigation', () => {
    const syllabusWithNeighbours: Video[] = [
      { ...MOCK_VIDEO, id: 'vid-0', title: 'Week 0', isLocked: false },
      { ...MOCK_VIDEO, isLocked: false },
      { ...MOCK_VIDEO, id: 'vid-2', title: 'Week 2', isLocked: false },
    ]

    it('links to the previous and next video of the course (signed out)', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)
      vi.mocked(fetchCourseSyllabus).mockResolvedValue(syllabusWithNeighbours)

      render(await CourseVideoPage(makeParams()))

      const prev = screen.getByRole('link', { name: /previous video/i })
      expect(prev.getAttribute('href')).toBe(`/courses/${COURSE_ID}/videos/vid-0`)
      expect(prev.getAttribute('aria-label')).toBe('Previous video: Week 0')
      const next = screen.getByRole('link', { name: /next video/i })
      expect(next.getAttribute('href')).toBe(`/courses/${COURSE_ID}/videos/vid-2`)
      expect(next.getAttribute('aria-label')).toBe('Next video: Week 2')
    })

    it('renders responsive labels: decorative arrows and a viewport-gated "video" word', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)
      vi.mocked(fetchCourseSyllabus).mockResolvedValue(syllabusWithNeighbours)

      render(await CourseVideoPage(makeParams()))

      const prevButton = screen.getByRole('link', { name: /previous video/i })
      const nextButton = screen.getByRole('link', { name: /next video/i })
      const prev = within(prevButton)
      const next = within(nextButton)

      // Both buttons share the same layout classes so they never wrap.
      expect(prevButton.className).toContain('gap-2 whitespace-nowrap')
      expect(nextButton.className).toContain('gap-2 whitespace-nowrap')

      // The arrows are decorative — the buttons' aria-labels carry the meaning.
      expect(prev.getByText('\u2190').getAttribute('aria-hidden')).toBe('true')
      expect(next.getByText('\u2192').getAttribute('aria-hidden')).toBe('true')

      // Base labels are always rendered...
      expect(prev.getByText('Previous', { exact: true })).toBeTruthy()
      expect(next.getByText('Next', { exact: true })).toBeTruthy()

      // ...while the " video" word is display:none below its breakpoint:
      // Previous needs ~430px of viewport, Next ~380px.
      const prevWord = prev.getByText('video', { exact: true })
      const nextWord = next.getByText('video', { exact: true })
      expect(prevWord.className).toBe('hidden min-[480px]:inline')
      expect(nextWord.className).toBe('hidden min-[400px]:inline')
    })

    it('skips locked videos when looking for neighbours', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)
      vi.mocked(fetchCourseSyllabus).mockResolvedValue([
        { ...MOCK_VIDEO, id: 'vid-0', title: 'Week 0', isLocked: true },
        { ...MOCK_VIDEO, isLocked: false },
        { ...MOCK_VIDEO, id: 'vid-2', title: 'Week 2', isLocked: true },
        { ...MOCK_VIDEO, id: 'vid-3', title: 'Week 3', isLocked: false },
      ])

      render(await CourseVideoPage(makeParams()))

      expect(screen.queryByRole('link', { name: /previous video/i })).toBeNull()
      const next = screen.getByRole('link', { name: /next video/i })
      expect(next.getAttribute('href')).toBe(`/courses/${COURSE_ID}/videos/vid-3`)
    })

    it('shows only the next button on the first video', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)
      vi.mocked(fetchCourseSyllabus).mockResolvedValue([
        { ...MOCK_VIDEO, isLocked: false },
        { ...MOCK_VIDEO, id: 'vid-2', title: 'Week 2', isLocked: false },
      ])

      render(await CourseVideoPage(makeParams()))

      expect(screen.queryByRole('link', { name: /previous video/i })).toBeNull()
      expect(screen.getByRole('link', { name: /next video/i })).toBeTruthy()
    })

    it('shows only the previous button on the last video', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)
      vi.mocked(fetchCourseSyllabus).mockResolvedValue([
        { ...MOCK_VIDEO, id: 'vid-0', title: 'Week 0', isLocked: false },
        { ...MOCK_VIDEO, isLocked: false },
      ])

      render(await CourseVideoPage(makeParams()))

      expect(screen.getByRole('link', { name: /previous video/i })).toBeTruthy()
      expect(screen.queryByRole('link', { name: /next video/i })).toBeNull()
    })

    it('hides the navigation when the syllabus fetch fails', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(FREE_COURSE)
      vi.mocked(fetchCourseSyllabus).mockRejectedValue(new Error('Service unavailable'))

      render(await CourseVideoPage(makeParams()))

      expect(player()).toBeTruthy()
      expect(screen.queryByRole('navigation')).toBeNull()
    })

    it('navigates through the authenticated playlist for signed-in viewers', async () => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-1' } as never)
      vi.mocked(fetchCourseVideos).mockImplementation((async (
        _courseId: string,
        videoId?: string,
      ) =>
        videoId
          ? { ...MOCK_VIDEO, id: 'vid-2', progressSecs: 0 }
          : [
              { ...MOCK_VIDEO, id: 'vid-1', isLocked: false },
              { ...MOCK_VIDEO, id: 'vid-2', isLocked: false },
              { ...MOCK_VIDEO, id: 'vid-3', title: 'Week 3', isLocked: true },
            ]) as never)

      render(await CourseVideoPage(makeParams('vid-2')))

      const prev = screen.getByRole('link', { name: /previous video/i })
      expect(prev.getAttribute('href')).toBe(`/courses/${COURSE_ID}/videos/vid-1`)
      // vid-3 is drip-locked — no next button rather than a link to a lock.
      expect(screen.queryByRole('link', { name: /next video/i })).toBeNull()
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

    it('redirects to the unauthorized error page when the /me flow reports no auth token', async () => {
      vi.mocked(fetchCourseVideos).mockRejectedValue(new Error('User is not authenticated'))

      await expect(CourseVideoPage(makeParams(OTHER_VIDEO_ID))).rejects.toThrow('NEXT_REDIRECT')

      expect(mockRedirect).toHaveBeenCalledWith('/?error=unauthorized')
    })

    it('shows a failure message when the /me flow fails with a non-auth error', async () => {
      vi.mocked(fetchCourseVideos).mockRejectedValue(new Error('Course videos API responded with 503'))

      render(await CourseVideoPage(makeParams(OTHER_VIDEO_ID)))

      expect(screen.getByText(/failed to load video/i)).toBeTruthy()
    })

    it('shows a failure message when the /me flow rejects with a non-Error value', async () => {
      vi.mocked(fetchCourseVideos).mockRejectedValue('not-an-error')

      render(await CourseVideoPage(makeParams(OTHER_VIDEO_ID)))

      expect(screen.getByText(/failed to load video/i)).toBeTruthy()
    })

    it('still plays the video when the playlist or the suggestions fetch fails', async () => {
      // First call: the single-video read (succeeds). Second call: the
      // best-effort playlist for prev/next (fails) — the catch(() => null)
      // path. The suggestions fetch fails too — the catch(() => []) path.
      vi.mocked(fetchCourseVideos)
        .mockResolvedValueOnce({ ...MOCK_VIDEO, progressSecs: 0 } as never)
        .mockRejectedValueOnce(new Error('Service unavailable'))
      vi.mocked(fetchSuggestedCourses).mockRejectedValue(new Error('Service unavailable'))

      render(await CourseVideoPage(makeParams(OTHER_VIDEO_ID)))

      expect(player()).toBeTruthy()
      expect(screen.queryByRole('navigation')).toBeNull()
      expect(screen.queryByRole('heading', { name: 'Find your next course' })).toBeNull()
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

  describe('course lookup fallback', () => {
    it('renders with the default title when the course cannot be fetched', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(null)

      render(await CourseVideoPage(makeParams()))

      expect(player()).toBeTruthy()
      expect(
        screen.getByRole('heading', {
          name: `Course videos - ${MOCK_VIDEO.title}`,
        }),
      ).toBeTruthy()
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