// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

import CourseCard from '@/app/components/organisms/CourseCard'
import type { Course } from '@/app/types/course'

vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} />
    ),
}))
vi.mock('next/link', () => ({
    default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; className?: string }) => (
        <a href={href} {...rest}>{children}</a>
    ),
}))

const BASE_COURSE: Course = {
    id: 'course-1',
    title: 'Flutters Online Training Programme',
    description: 'Learn Flutter from scratch',
    thumbnail: 'https://example.com/thumb.jpg',
    sortOrder: 0,
    isFree: false,
    teaserVideo: null,
    plans: [],
}

describe('CourseCard', () => {
    afterEach(cleanup)

    it('renders the course title', () => {
        render(<CourseCard course={BASE_COURSE} />)

        expect(screen.getByText(BASE_COURSE.title)).toBeTruthy()
    })

    it('links to the course detail page', () => {
        render(<CourseCard course={BASE_COURSE} />)

        const link = screen.getByRole('link')
        expect(link.getAttribute('href')).toBe('/courses/course-1')
    })

    it('renders the thumbnail image when thumbnail is set', () => {
        render(<CourseCard course={BASE_COURSE} />)

        const img = screen.getByRole('img')
        expect(img.getAttribute('src')).toBe(BASE_COURSE.thumbnail)
        expect(img.getAttribute('alt')).toBe(BASE_COURSE.title)
    })

    it('renders the fallback emoji when thumbnail is null', () => {
        render(<CourseCard course={{ ...BASE_COURSE, thumbnail: null }} />)

        expect(screen.queryByRole('img')).toBeNull()
        expect(screen.getByText('🎓')).toBeTruthy()
    })

    it('does not render progress by default', () => {
        render(<CourseCard course={BASE_COURSE} />)

        expect(screen.queryByRole('progressbar')).toBeNull()
        expect(screen.queryByText(/lessons watched/i)).toBeNull()
    })

    it('renders the progress bar and lesson counts when progress is provided', () => {
        render(<CourseCard course={BASE_COURSE} progress={{ watched: 3, total: 6 }} />)

        const bar = screen.getByRole('progressbar')
        expect(bar.getAttribute('aria-valuenow')).toBe('50')
        expect(screen.getByText('3 of 6 lessons watched')).toBeTruthy()
    })

    it('still links to the course detail page when progress is provided', () => {
        render(<CourseCard course={BASE_COURSE} progress={{ watched: 1, total: 2 }} />)

        const link = screen.getByRole('link')
        expect(link.getAttribute('href')).toBe('/courses/course-1')
    })

    it('does not render the progress bar when the course has no videos', () => {
        render(<CourseCard course={BASE_COURSE} progress={{ watched: 0, total: 0 }} />)

        expect(screen.queryByRole('progressbar')).toBeNull()
    })

    it('does not render the progress bar when progress is null', () => {
        render(<CourseCard course={BASE_COURSE} progress={null} />)

        expect(screen.queryByRole('progressbar')).toBeNull()
    })
})
