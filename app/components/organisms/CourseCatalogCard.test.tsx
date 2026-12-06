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
import type { Plan } from '@/app/types/plan'

const BASE_PLAN: Plan = {
  id: 'plan-ballet',
  name: 'Ballet Foundations',
  description: 'Build your classical technique from the ground up.',
  isFree: false,
  billingInterval: 'monthly',
  pricePence: 1999,
  isActive: true,
  thumbnail: 'https://example.com/thumb.jpg',
}

describe('CourseCatalogCard', () => {
  afterEach(cleanup)

  it('renders the plan name', () => {
    render(<CourseCatalogCard plan={BASE_PLAN} />)

    expect(screen.getByText(BASE_PLAN.name)).toBeTruthy()
  })

  it('renders the plan description', () => {
    render(<CourseCatalogCard plan={BASE_PLAN} />)

    expect(screen.getByText(BASE_PLAN.description!)).toBeTruthy()
  })

  it('renders the formatted price', () => {
    render(<CourseCatalogCard plan={BASE_PLAN} />)

    expect(screen.getByText('£19.99 / month')).toBeTruthy()
  })

  it('renders "Free" for a free plan', () => {
    render(
      <CourseCatalogCard
        plan={{ ...BASE_PLAN, isFree: true, pricePence: null, billingInterval: null }}
      />,
    )

    expect(screen.getByText('Free')).toBeTruthy()
  })

  it('links to the course detail page', () => {
    render(<CourseCatalogCard plan={BASE_PLAN} />)

    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/courses/plan-ballet')
  })

  it('renders the thumbnail image when thumbnail is set', () => {
    render(<CourseCatalogCard plan={BASE_PLAN} />)

    const img = screen.getByRole('img')
    expect(img.getAttribute('src')).toBe(BASE_PLAN.thumbnail)
    expect(img.getAttribute('alt')).toBe(BASE_PLAN.name)
  })

  it('renders the fallback emoji when thumbnail is null', () => {
    render(<CourseCatalogCard plan={{ ...BASE_PLAN, thumbnail: null }} />)

    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('🎓')).toBeTruthy()
  })

  it('omits the description when it is null', () => {
    render(<CourseCatalogCard plan={{ ...BASE_PLAN, description: null }} />)

    expect(screen.getByText(BASE_PLAN.name)).toBeTruthy()
  })
})
