// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}))

// CourseCreateForm calls useRouter().push after a successful create.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

import AdminNewCoursePage from '@/app/admin/courses/new/page'

describe('app/admin/courses/new', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders the create form with the video manager disabled beneath it', () => {
    render(<AdminNewCoursePage />)

    expect(screen.getByRole('heading', { name: 'New course' })).toBeDefined()
    // The create form's fields are present (the form itself has no accessible
    // name, so it does not expose the form role).
    expect(screen.getByLabelText('Course title')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Create course' })).toBeDefined()

    // The video manager placeholder is present but inert until the course
    // exists (it carries no interactive controls).
    const manager = screen.getByRole('region', { name: /Video manager/ })
    expect(manager.textContent).toContain('Available after the course is saved.')

    // Back link returns to the catalogue.
    expect(screen.getByRole('link', { name: /Back to courses/ }).getAttribute('href')).toBe('/admin')
  })
})