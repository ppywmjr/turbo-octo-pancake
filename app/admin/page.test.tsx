// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

const { mockRedirect } = vi.hoisted(() => ({
  mockRedirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`)
  }),
}))
vi.mock('next/navigation', () => ({
  redirect: mockRedirect,
}))

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}))

vi.mock('@/app/lib/admin', () => ({
  fetchAdminCourses: vi.fn(),
}))

import { fetchAdminCourses } from '@/app/lib/admin'
import AdminCoursesPage from '@/app/admin/page'
import type { AdminCourse } from '@/app/types/admin'

const LISTED: AdminCourse = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Listed Course',
  description: null,
  thumbnail: null,
  sortOrder: 0,
  isFree: false,
  isPublished: true,
  isUnlisted: false,
  releaseMode: 'instant',
  videoReleaseDayCount: null,
  videoCount: 2,
  teaserVideo: null,
  plans: [],
}

const DRAFT: AdminCourse = { ...LISTED, id: '22222222-2222-4222-8222-222222222222', title: 'Draft Course', isPublished: false }
const UNLISTED: AdminCourse = { ...LISTED, id: '33333333-3333-4333-8333-333333333333', title: 'Unlisted Course', isUnlisted: true }

async function renderPage() {
  return render(await AdminCoursesPage())
}

describe('app/admin (course catalogue)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('renders one row per course with the Edit course link', async () => {
    vi.mocked(fetchAdminCourses).mockResolvedValue([LISTED])

    await renderPage()

    expect(screen.getByText('Listed Course')).toBeDefined()
    const link = screen.getByRole('link', { name: 'Edit course' })
    expect(link.getAttribute('href')).toBe(`/admin/courses/${LISTED.id}`)
    expect(screen.getByText('2 videos')).toBeDefined()
  })

  it('offers a Create course button linking to /admin/courses/new', async () => {
    vi.mocked(fetchAdminCourses).mockResolvedValue([LISTED])

    await renderPage()

    const create = screen.getByRole('link', { name: 'Create course' })
    expect(create.getAttribute('href')).toBe('/admin/courses/new')
  })

  it('badges drafts and unlisted courses (never both)', async () => {
    vi.mocked(fetchAdminCourses).mockResolvedValue([DRAFT, UNLISTED])

    await renderPage()

    expect(screen.getByText('Draft')).toBeDefined()
    expect(screen.getByText('Unlisted')).toBeDefined()
    // The Draft row must not carry an Unlisted badge and vice versa: one each.
    expect(screen.getAllByText('Draft')).toHaveLength(1)
    expect(screen.getAllByText('Unlisted')).toHaveLength(1)
  })

  it('badges free courses and pluralises the video/plan counts', async () => {
    const FREE_SINGULAR: AdminCourse = {
      ...LISTED,
      id: '44444444-4444-4444-8444-444444444444',
      title: 'Free Course',
      isFree: true,
      videoCount: 1,
      plans: [{ id: 'p1', name: 'Free Plan', pricePence: 0, isFree: true, isActive: true }],
    }
    const PLURAL: AdminCourse = {
      ...LISTED,
      id: '55555555-5555-4555-8555-555555555555',
      title: 'Plural Course',
      videoCount: 2,
      plans: [
        { id: 'p1', name: 'Plan A', pricePence: 999, isFree: false, isActive: true },
        { id: 'p2', name: 'Plan B', pricePence: 1999, isFree: false, isActive: true },
      ],
    }
    vi.mocked(fetchAdminCourses).mockResolvedValue([FREE_SINGULAR, PLURAL])

    await renderPage()

    expect(screen.getByText('Free')).toBeDefined()
    // The count line is split across text nodes, so match on the paragraph.
    const countLine = (text: string) =>
      screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === text)
    expect(countLine('1 video · 1 plan')).toBeDefined()
    expect(countLine('2 videos · 2 plans')).toBeDefined()
  })

  it('shows the empty state when there are no courses', async () => {
    vi.mocked(fetchAdminCourses).mockResolvedValue([])

    await renderPage()

    expect(screen.getByText('No courses yet.')).toBeDefined()
    // The create button is still offered.
    expect(screen.getByRole('link', { name: 'Create course' })).toBeDefined()
  })

  it('redirects home when the backend is unreachable', async () => {
    vi.mocked(fetchAdminCourses).mockResolvedValue(null)

    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT:/?error=unauthorized')
    expect(mockRedirect).toHaveBeenCalledWith('/?error=unauthorized')
  })
})