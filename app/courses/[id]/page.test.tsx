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

vi.mock('@/app/lib/courses', () => ({
  fetchCourse: vi.fn(),
  fetchCourses: vi.fn(),
  fetchSuggestedCourses: vi.fn(),
}))
vi.mock('@/app/lib/courseVideos', () => ({
  fetchCourseVideos: vi.fn(),
  fetchCourseSyllabus: vi.fn(),
}))
vi.mock('@/app/components/organisms/CourseCatalogCard', () => ({
  default: ({ course }: { course: { id: string; title: string } }) => (
    <div data-testid="catalog-card" data-course-id={course.id}>
      <span>{course.title}</span>
    </div>
  ),
}))
vi.mock('@/app/components/molecules/SubscribeActions', () => ({
  default: ({ planId, isSignedIn, canPurchase }: { planId: string; isSignedIn: boolean; canPurchase: boolean }) => (
    <div
      data-testid="subscribe-actions"
      data-plan-id={planId}
      data-signed-in={String(isSignedIn)}
      data-can-purchase={String(canPurchase)}
    />
  ),
}))
vi.mock('@/app/components/molecules/ActivateCodeButton', () => ({
  default: () => <div data-testid="activate-code-button" />,
}))

vi.mock('@/app/components/organisms/YoutubePlayer', () => ({
  default: ({
    videoId,
    ytVideoId,
    title,
    courseId,
    trackProgress,
  }: {
    videoId: string
    ytVideoId: string
    title: string
    courseId: string
    trackProgress?: boolean
  }) => (
    <div
      data-testid="youtube-player"
      data-video-id={videoId}
      data-yt-video-id={ytVideoId}
      data-title={title}
      data-course-id={courseId}
      data-track-progress={String(trackProgress ?? true)}
    />
  ),
}))

import { auth } from '@clerk/nextjs/server'
import { fetchCourse, fetchCourses, fetchSuggestedCourses } from '@/app/lib/courses'
import { fetchCourseVideos, fetchCourseSyllabus } from '@/app/lib/courseVideos'
import CourseDetailPage from '@/app/courses/[id]/page'
import type { Course, PlanSummary } from '@/app/types/course'
import type { Video } from '@/app/types/video'

const MOCK_PLAN: PlanSummary = {
  id: 'plan-uuid-ballet',
  name: 'Ballet Monthly Plan',
  pricePence: 1999,
  billingInterval: 'monthly',
  isFree: false,
  isActive: true,
}

const MOCK_FREE_PLAN: PlanSummary = {
  id: 'plan-uuid-free',
  name: 'Free Starter Plan',
  pricePence: null,
  billingInterval: null,
  isFree: true,
  isActive: true,
}

/** The course id is deliberately different from any plan id. */
const MOCK_COURSE: Course = {
  id: 'course-uuid-ballet',
  title: 'Ballet Foundations',
  description: 'Build your classical technique from the ground up.',
  thumbnail: null,
  sortOrder: 0,
  isFree: false,
  teaserVideo: null,
  plans: [MOCK_PLAN],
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

function makeParams(id = 'course-uuid-ballet') {
  return { params: Promise.resolve({ id }) }
}

describe('Course detail page', () => {
  beforeEach(() => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never)
    vi.mocked(fetchCourse).mockResolvedValue(MOCK_COURSE)
    vi.mocked(fetchCourses).mockResolvedValue({
      courses: [],
      hasMore: false,
      total: 0,
      offset: 0,
      limit: 20,
    })
    vi.mocked(fetchCourseVideos as (courseId: string) => Promise<Video[]>).mockResolvedValue(MOCK_VIDEOS)
    vi.mocked(fetchCourseSyllabus).mockResolvedValue(MOCK_VIDEOS)
    vi.mocked(fetchSuggestedCourses).mockResolvedValue([])
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  // ── Course lookup ───────────────────────────────────────────────────────────

  describe('course lookup', () => {
    it('fetches the course by its course id from GET /courses/:id', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(fetchCourse).toHaveBeenCalledWith('course-uuid-ballet')
    })

    it('redirects to home with course_not_found when the course does not exist', async () => {
      vi.mocked(fetchCourse).mockResolvedValue(null)

      await expect(CourseDetailPage(makeParams('nope'))).rejects.toThrow('NEXT_REDIRECT')
      expect(mockRedirect).toHaveBeenCalledWith('/?error=course_not_found')
    })

    it('redirects to home with course_not_found when the course fetch fails', async () => {
      vi.mocked(fetchCourse).mockRejectedValue(new Error('Course API responded with 503'))

      await expect(CourseDetailPage(makeParams('nope'))).rejects.toThrow('NEXT_REDIRECT')
      expect(mockRedirect).toHaveBeenCalledWith('/?error=course_not_found')
    })
  })

  // ── Course banner ──────────────────────────────────────────────────────────

  describe('course banner', () => {
    it('renders the course thumbnail image when the course has one', async () => {
      vi.mocked(fetchCourse).mockResolvedValue({
        ...MOCK_COURSE,
        thumbnail: 'https://example.com/course.jpg',
      })

      render(await CourseDetailPage(makeParams()))

      const img = await screen.findByAltText(MOCK_COURSE.title)
      expect(img.getAttribute('src')).toBe('https://example.com/course.jpg')
    })

    it('renders the graduation-cap fallback when the course has no thumbnail', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByAltText(MOCK_COURSE.title)).toBeNull()
      expect(screen.getByText('🎓')).toBeTruthy()
    })

    it('replaces the thumbnail with the webapp player when the course has a teaser', async () => {
      vi.mocked(fetchCourse).mockResolvedValue({
        ...MOCK_COURSE,
        thumbnail: 'https://example.com/course.jpg',
        teaserVideo: {
          id: 'vid-teaser',
          title: 'Free sampler',
          url: 'https://www.youtube.com/watch?v=teaser123',
          thumbnail: 'https://example.com/teaser.jpg',
        },
      })

      render(await CourseDetailPage(makeParams()))

      const player = screen.getByTestId('youtube-player')
      expect(player.getAttribute('data-video-id')).toBe('vid-teaser')
      expect(player.getAttribute('data-yt-video-id')).toBe('teaser123')
      expect(player.getAttribute('data-title')).toBe('Free sampler')
      expect(player.getAttribute('data-course-id')).toBe('course-uuid-ballet')
      // No progress is reported for the free sample video.
      expect(player.getAttribute('data-track-progress')).toBe('false')
      // The static hero image is gone — the video takes its place.
      expect(screen.queryByAltText(MOCK_COURSE.title)).toBeNull()
    })

    it('falls back to the thumbnail when the teaser is not a YouTube URL', async () => {
      vi.mocked(fetchCourse).mockResolvedValue({
        ...MOCK_COURSE,
        thumbnail: 'https://example.com/course.jpg',
        teaserVideo: {
          id: 'vid-teaser',
          title: 'Free sampler',
          url: 'https://example.com/not-youtube.mp4',
          thumbnail: 'https://example.com/teaser.jpg',
        },
      })

      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByTestId('youtube-player')).toBeNull()
      const img = await screen.findByAltText(MOCK_COURSE.title)
      expect(img.getAttribute('src')).toBe('https://example.com/course.jpg')
    })
  })

  // ── Not enrolled (signed out) ──────────────────────────────────────────────

  describe('when signed out (not enrolled)', () => {
    it('renders the course name and description', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByRole('heading', { name: MOCK_COURSE.title })).toBeTruthy()
      expect(screen.getByText(MOCK_COURSE.description!)).toBeTruthy()
    })

    it('renders the formatted price from the course plans', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('£19.99 / month')).toBeTruthy()
    })

    it('renders the billing info', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('Billed per month')).toBeTruthy()
    })

    it('renders the subscribe actions with the chosen plan id, as signed out', async () => {
      render(await CourseDetailPage(makeParams()))

      const actions = screen.getByTestId('subscribe-actions')
      expect(actions.getAttribute('data-plan-id')).toBe('plan-uuid-ballet')
      expect(actions.getAttribute('data-signed-in')).toBe('false')
    })

    it('renders the locked preview grid (video titles as cards, no video links)', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByRole('heading', { name: /what you'll learn/i })).toBeTruthy()
      expect(screen.getByText('Week 1 — Posture & Alignment')).toBeTruthy()
      expect(screen.getByText('Week 2 — Plié & Relevé')).toBeTruthy()
      expect(screen.getByText('Week 3 — Port de Bras')).toBeTruthy()
      // Locked: no links to the video pages
      expect(screen.queryByRole('link', { name: /week 1/i })).toBeNull()
    })

    it('uses the course thumbnail (not the video thumbnail) on the locked cards', async () => {
      vi.mocked(fetchCourse).mockResolvedValue({
        ...MOCK_COURSE,
        thumbnail: 'https://example.com/course.jpg',
      })

      render(await CourseDetailPage(makeParams()))

      // The locked card image is the course thumbnail, keyed by the video title.
      const lockedCardImg = screen.getByAltText('Week 1 — Posture & Alignment')
      expect(lockedCardImg.getAttribute('src')).toBe('https://example.com/course.jpg')
      expect(screen.queryByAltText('Week 2 — Plié & Relevé')?.getAttribute('src')).toBe(
        'https://example.com/course.jpg',
      )
    })

    it("does not fetch the user's courses when signed out", async () => {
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
      vi.mocked(fetchCourse).mockResolvedValue({
        ...MOCK_COURSE,
        plans: [MOCK_FREE_PLAN],
      })

      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('Free')).toBeTruthy()
      expect(screen.queryByText(/billed per/i)).toBeNull()
    })

    it('uses the cheapest paid plan when the course has several plans', async () => {
      vi.mocked(fetchCourse).mockResolvedValue({
        ...MOCK_COURSE,
        plans: [
          MOCK_PLAN,
          { id: 'plan-uuid-cheap', name: 'Budget Plan', pricePence: 999, billingInterval: 'monthly', isFree: false, isActive: true },
          { id: 'plan-uuid-pricey', name: 'Premium Plan', pricePence: 4999, billingInterval: 'yearly', isFree: false, isActive: true },
        ],
      })

      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('£9.99 / month')).toBeTruthy()
      expect(screen.getByTestId('subscribe-actions').getAttribute('data-plan-id')).toBe('plan-uuid-cheap')
    })

    it('shows the invite-only explanation (no price, no "Contact us") for activation-code-only plans', async () => {
      // Mirrors the production "Safra" course: active, non-free plans with
      // pricePence null — not purchasable; access is via activation code.
      vi.mocked(fetchCourse).mockResolvedValue({
        ...MOCK_COURSE,
        plans: [
          { id: 'plan-uuid-a', name: 'Safra', pricePence: null, billingInterval: null, isFree: false, isActive: true },
          { id: 'plan-uuid-b', name: '', pricePence: null, billingInterval: null, isFree: false, isActive: true },
        ],
      })

      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('Invite only')).toBeTruthy()
      expect(screen.getByText(/can't be purchased right now/i)).toBeTruthy()
      expect(screen.queryByText(/contact us/i)).toBeNull()
      expect(screen.queryByText(/billed per/i)).toBeNull()
      // The activation-code action must not be hidden.
      const actions = screen.getByTestId('subscribe-actions')
      expect(actions.getAttribute('data-plan-id')).toBe('plan-uuid-a')
    })

    it('shows the price (not the invite-only explanation) for priced plans', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('£19.99 / month')).toBeTruthy()
      expect(screen.queryByText('Invite only')).toBeNull()
    })

    it('hides the price and subscribe actions when the course has no plans', async () => {
      vi.mocked(fetchCourse).mockResolvedValue({ ...MOCK_COURSE, plans: [] })

      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByText('£19.99 / month')).toBeNull()
      expect(screen.queryByTestId('subscribe-actions')).toBeNull()
      expect(screen.queryByText(/billed per/i)).toBeNull()
    })
  })

  // ── Not enrolled (signed in) ───────────────────────────────────────────────

  describe('when signed in but not enrolled', () => {
    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-1' } as never)
    })

    it('renders the subscribe actions as signed in when the course is not enrolled', async () => {
      // User is enrolled in a different course
      vi.mocked(fetchCourses).mockResolvedValue({
        courses: [{ ...MOCK_COURSE, id: 'course-uuid-other' }],
        hasMore: false,
        total: 1,
        offset: 0,
        limit: 20,
      })

      render(await CourseDetailPage(makeParams()))

      const actions = screen.getByTestId('subscribe-actions')
      expect(actions.getAttribute('data-signed-in')).toBe('true')
    })

    it('renders the locked preview grid of video cards', async () => {
      vi.mocked(fetchCourses).mockResolvedValue({
        courses: [{ ...MOCK_COURSE, id: 'course-uuid-other' }],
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

    it('detects enrolment by matching the course id from GET /me/courses', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(fetchCourses).toHaveBeenCalled()
      expect(screen.queryByTestId('subscribe-actions')).toBeNull()
    })

    it('hides the activation-code button for enrolled users', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByTestId('activate-code-button')).toBeNull()
    })

    it('does not render the price', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByText('£19.99 / month')).toBeNull()
    })

    it('does not render "Continue" or "View all videos" actions', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByRole('link', { name: /continue/i })).toBeNull()
      expect(screen.queryByRole('link', { name: /view all videos/i })).toBeNull()
    })

    it('renders the Videos grid with links to each video player page', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByRole('heading', { name: /videos/i })).toBeTruthy()
      expect(screen.queryByRole('heading', { name: /what you'll learn/i })).toBeNull()
      const link = screen.getByRole('link', { name: /week 2/i })
      expect(link.getAttribute('href')).toBe('/courses/course-uuid-ballet/videos/vid-2')
    })

    it('shows Watched and In Progress badges on the video cards', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText('Watched')).toBeTruthy()
      expect(screen.getByText('In Progress')).toBeTruthy()
    })

    it('shows a message when the enrolled course has no videos', async () => {
      vi.mocked(fetchCourseVideos as (courseId: string) => Promise<Video[]>).mockResolvedValue([])

      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText(/no videos found for this course/i)).toBeTruthy()
    })

    it('shows the no-videos message when the videos fetch fails', async () => {
      vi.mocked(fetchCourseVideos as (courseId: string) => Promise<Video[]>).mockRejectedValue(
        new Error('Service unavailable'),
      )

      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText(/no videos found for this course/i)).toBeTruthy()
      expect(screen.queryByTestId('subscribe-actions')).toBeNull()
    })
  })
  // ── Free content (teaser videos and free courses) ──────────────────────────

  describe('free preview on a paid course', () => {
    const TEASER_VIDEO: Video = { ...MOCK_VIDEOS[0], isLocked: false }
    const LOCKED_VIDEOS: Video[] = [
      TEASER_VIDEO,
      { ...MOCK_VIDEOS[1], isLocked: true },
      { ...MOCK_VIDEOS[2], isLocked: true },
    ]

    beforeEach(() => {
      vi.mocked(fetchCourse).mockResolvedValue({
        ...MOCK_COURSE,
        teaserVideo: {
          id: 'vid-1',
          title: MOCK_VIDEOS[0].title,
          url: MOCK_VIDEOS[0].url,
          thumbnail: MOCK_VIDEOS[0].thumbnail,
        },
      })
      vi.mocked(fetchCourseSyllabus).mockResolvedValue(LOCKED_VIDEOS)
    })

    it('plays the teaser in the banner and leaves it out of the grid', async () => {
      render(await CourseDetailPage(makeParams()))

      // The banner plays the teaser with the webapp player…
      const player = screen.getByTestId('youtube-player')
      expect(player.getAttribute('data-video-id')).toBe('vid-1')
      // …so the grid doesn't list it again.
      expect(screen.queryByText('Week 1 — Posture & Alignment')).toBeNull()
    })

    it('keeps the remaining videos locked (no links)', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByRole('link', { name: /week 2/i })).toBeNull()
      expect(screen.queryByRole('link', { name: /week 3/i })).toBeNull()
      expect(screen.getByText('Week 2 — Plié & Relevé')).toBeTruthy()
    })

    it('hides the free-preview hint when the teaser is the only unlocked video', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByText(/watch the free preview below/i)).toBeNull()
    })

    it('hides the section when the teaser is the only video', async () => {
      vi.mocked(fetchCourseSyllabus).mockResolvedValue([TEASER_VIDEO])

      render(await CourseDetailPage(makeParams()))

      expect(
        screen.queryByRole('heading', { name: /what you'll learn/i }),
      ).toBeNull()
    })
  })

  describe('free course', () => {
    const FREE_VIDEOS: Video[] = MOCK_VIDEOS.map((v) => ({ ...v, isLocked: false }))

    beforeEach(() => {
      vi.mocked(fetchCourse).mockResolvedValue({
        ...MOCK_COURSE,
        isFree: true,
        plans: [],
      })
      vi.mocked(fetchCourseSyllabus).mockResolvedValue(FREE_VIDEOS)
    })

    it('links every video card to its watch page', async () => {
      render(await CourseDetailPage(makeParams()))

      for (const video of MOCK_VIDEOS) {
        const link = screen.getByRole('link', { name: new RegExp(video.title.slice(0, 10), 'i') })
        expect(link.getAttribute('href')).toBe(`/courses/course-uuid-ballet/videos/${video.id}`)
      }
    })

    it('shows the free-course hint', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.getByText(/this course is free/i)).toBeTruthy()
    })

    it('renders no price or subscribe actions when the free course has no plans', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByTestId('subscribe-actions')).toBeNull()
    })
  })

  // ── "Find your next course" band ────────────────────────────────────────────

  describe('"Find your next course" band', () => {
    const SUGGESTED_COURSE: Course = {
      id: 'course-uuid-other',
      title: 'Pointe Essentials',
      description: null,
      thumbnail: null,
      sortOrder: 1,
      isFree: false,
      teaserVideo: null,
      plans: [MOCK_PLAN],
    }

    it('renders the suggested courses at the bottom of the page', async () => {
      vi.mocked(fetchSuggestedCourses).mockResolvedValue([SUGGESTED_COURSE])

      render(await CourseDetailPage(makeParams()))

      expect(screen.getByRole('heading', { name: 'Find your next course' })).toBeTruthy()
      expect(
        screen.getByTestId('catalog-card').getAttribute('data-course-id'),
      ).toBe('course-uuid-other')
    })

    it('asks for suggestions excluding the current course, passing the viewer id when signed in', async () => {
      vi.mocked(auth).mockResolvedValue({ userId: 'user-1' } as never)

      render(await CourseDetailPage(makeParams()))

      expect(fetchSuggestedCourses).toHaveBeenCalledWith({
        excludeCourseId: 'course-uuid-ballet',
        userId: 'user-1',
      })
    })

    it('hides the band when there are no suggestions', async () => {
      render(await CourseDetailPage(makeParams()))

      expect(screen.queryByRole('heading', { name: 'Find your next course' })).toBeNull()
      expect(screen.queryAllByTestId('catalog-card')).toHaveLength(0)
    })

    it('hides the band when the suggestions fetch fails', async () => {
      vi.mocked(fetchSuggestedCourses).mockRejectedValue(new Error('Service unavailable'))

      render(await CourseDetailPage(makeParams()))

      expect(screen.getByRole('heading', { name: MOCK_COURSE.title })).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Find your next course' })).toBeNull()
    })
  })
})
