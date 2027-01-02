// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('server-only', () => ({}))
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

import CourseCatalogCard from '@/app/components/organisms/CourseCatalogCard'
import type { Course, PlanSummary } from '@/app/types/course'

const BASE_PLAN: PlanSummary = {
  id: 'plan-uuid-ballet',
  name: 'Ballet Monthly Plan',
  pricePence: 1999,
  billingInterval: 'monthly',
  isFree: false,
  isActive: true,
}

const BASE_COURSE: Course = {
  id: 'course-uuid-ballet',
  title: 'Ballet Foundations',
  description: 'Build your classical technique from the ground up.',
  thumbnail: 'https://example.com/thumb.jpg',
  sortOrder: 0,
  isFree: false,
  teaserVideo: null,
  plans: [BASE_PLAN],
}

describe('CourseCatalogCard', () => {
  afterEach(cleanup)

  it('renders the course title', () => {
    render(<CourseCatalogCard course={BASE_COURSE} />)

    expect(screen.getByText(BASE_COURSE.title)).toBeTruthy()
  })

  it('renders the course description', () => {
    render(<CourseCatalogCard course={BASE_COURSE} />)

    expect(screen.getByText(BASE_COURSE.description!)).toBeTruthy()
  })

  it('renders the formatted price from the single linked plan', () => {
    render(<CourseCatalogCard course={BASE_COURSE} />)

    expect(screen.getByText('£19.99 / month')).toBeTruthy()
  })

  it('renders "Free" for a course whose only plan is free', () => {
    render(
      <CourseCatalogCard
        course={{
          ...BASE_COURSE,
          plans: [{ ...BASE_PLAN, isFree: true, pricePence: null, billingInterval: null }],
        }}
      />,
    )

    expect(screen.getByText('Free')).toBeTruthy()
  })

  it('uses the cheapest paid plan when the course has several plans', () => {
    render(
      <CourseCatalogCard
        course={{
          ...BASE_COURSE,
          plans: [
            BASE_PLAN,
            { id: 'plan-uuid-cheap', name: 'Budget', pricePence: 999, billingInterval: 'monthly', isFree: false, isActive: true },
            { id: 'plan-uuid-pricey', name: 'Premium', pricePence: 4999, billingInterval: 'yearly', isFree: false, isActive: true },
          ],
        }}
      />,
    )

    expect(screen.getByText('£9.99 / month')).toBeTruthy()
  })

  it('renders no price when the course has no plans', () => {
    render(<CourseCatalogCard course={{ ...BASE_COURSE, plans: [] }} />)

    expect(screen.queryByText('£19.99 / month')).toBeNull()
    expect(screen.queryByText('Free')).toBeNull()
    expect(screen.getByText(BASE_COURSE.title)).toBeTruthy()
  })

  it('renders no price for an activation-code-only (invite-only) course', () => {
    render(
      <CourseCatalogCard
        course={{
          ...BASE_COURSE,
          plans: [{ ...BASE_PLAN, pricePence: null, billingInterval: null }],
        }}
      />,
    )

    expect(screen.queryByText('£19.99 / month')).toBeNull()
    expect(screen.queryByText(/contact us/i)).toBeNull()
    expect(screen.getByText(BASE_COURSE.title)).toBeTruthy()
  })

  it('links to the course detail page by course id', () => {
    render(<CourseCatalogCard course={BASE_COURSE} />)

    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/courses/course-uuid-ballet')
  })

  it('renders the thumbnail image when thumbnail is set', () => {
    render(<CourseCatalogCard course={BASE_COURSE} />)

    const img = screen.getByRole('img')
    expect(img.getAttribute('src')).toBe(BASE_COURSE.thumbnail)
    expect(img.getAttribute('alt')).toBe(BASE_COURSE.title)
  })

  it('renders the fallback emoji when thumbnail is null', () => {
    render(<CourseCatalogCard course={{ ...BASE_COURSE, thumbnail: null }} />)

    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('🎓')).toBeTruthy()
  })

  it('omits the description when it is null', () => {
    render(<CourseCatalogCard course={{ ...BASE_COURSE, description: null }} />)

    expect(screen.getByText(BASE_COURSE.title)).toBeTruthy()
  })

  it('sizes the thumbnail with the tall geometry aspect ratio (480x265)', () => {
    render(<CourseCatalogCard course={BASE_COURSE} />)

    const imageArea = screen.getByRole('img').parentElement as HTMLElement
    expect(imageArea.classList.contains('aspect-[480/265]')).toBe(true)
    expect(imageArea.classList.contains('overflow-hidden')).toBe(true)
  })
})