// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; 'aria-label'?: string }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}))

import SyllabusList from '@/app/components/organisms/SyllabusList'
import type { Video } from '@/app/types/video'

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

describe('SyllabusList', () => {
  afterEach(cleanup)

  describe('locked (not enrolled)', () => {
    it('renders every lesson title', () => {
      render(<SyllabusList videos={MOCK_VIDEOS} courseId="course-1" locked />)

      expect(screen.getByText('Week 1 — Posture & Alignment')).toBeTruthy()
      expect(screen.getByText('Week 2 — Plié & Relevé')).toBeTruthy()
      expect(screen.getByText('Week 3 — Port de Bras')).toBeTruthy()
    })

    it('does not render links to the video pages', () => {
      render(<SyllabusList videos={MOCK_VIDEOS} courseId="course-1" locked />)

      expect(screen.queryByRole('link', { name: /week 1/i })).toBeNull()
      expect(screen.queryByRole('link', { name: /week 2/i })).toBeNull()
    })

    it('does not render status badges', () => {
      render(<SyllabusList videos={MOCK_VIDEOS} courseId="course-1" locked />)

      expect(screen.queryByText('Watched')).toBeNull()
      expect(screen.queryByText('In Progress')).toBeNull()
    })
  })

  describe('unlocked (enrolled)', () => {
    it('renders every lesson title as a link to its video page', () => {
      render(<SyllabusList videos={MOCK_VIDEOS} courseId="course-1" />)

      const link = screen.getByRole('link', { name: /week 2/i })
      expect(link.getAttribute('href')).toBe('/courses/course-1/videos/vid-2')
    })

    it('shows a Watched badge for watched videos', () => {
      render(<SyllabusList videos={MOCK_VIDEOS} courseId="course-1" />)

      expect(screen.getByText('Watched')).toBeTruthy()
    })

    it('shows an In Progress badge for videos with progress', () => {
      render(<SyllabusList videos={MOCK_VIDEOS} courseId="course-1" />)

      expect(screen.getByText('In Progress')).toBeTruthy()
    })

    it('shows no badge for untouched videos', () => {
      const untouched: Video[] = [
        {
          id: 'vid-3',
          title: 'Week 3 — Port de Bras',
          url: 'https://www.youtube.com/watch?v=vid-3',
          thumbnail: 'https://example.com/vid-3.jpg',
          watched: false,
          progressSecs: 0,
        },
      ]
      render(<SyllabusList videos={untouched} courseId="course-1" />)

      expect(screen.queryByText('Watched')).toBeNull()
      expect(screen.queryByText('In Progress')).toBeNull()
    })

    it('includes the status in the link aria label', () => {
      render(<SyllabusList videos={MOCK_VIDEOS} courseId="course-1" />)

      expect(
        screen.getByRole('link', { name: 'Week 1 — Posture & Alignment, Watched' }),
      ).toBeTruthy()
    })
  })
})
