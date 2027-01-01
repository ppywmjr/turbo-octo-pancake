// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'
import type { ReactNode } from 'react'

/**
 * Focused tests for the drag-reorder handler (handleDragEnd).
 *
 * dnd-kit's pointer/keyboard machinery cannot be driven realistically in
 * jsdom, so the DnD wiring is replaced with pass-throughs that capture the
 * onDragEnd callback — the drag *outcome* is then invoked directly, which is
 * exactly what the real sensor pipeline would deliver. Row rendering is
 * stubbed too; the row UI itself has its own tests.
 */

type DragEndFn = (event: { active: { id: string } | null; over: { id: string } | null }) => void

let dragEndHandler: DragEndFn | null = null

vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>()
  return {
    ...actual,
    DndContext: ({ children, onDragEnd }: { children: ReactNode; onDragEnd: DragEndFn }) => {
      dragEndHandler = onDragEnd
      return <>{children}</>
    },
  }
})

vi.mock('@dnd-kit/sortable', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/sortable')>()
  return {
    ...actual,
    SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  }
})

vi.mock('@/app/components/organisms/admin/VideoSortableRow', () => ({
  default: ({
    video,
    isTeaser,
  }: {
    video: { title: string }
    isTeaser: boolean
  }) => (
    <li>
      <span>{video.title}</span>
      {isTeaser && <span>Teaser</span>}
    </li>
  ),
}))

import type { AdminCourseVideo } from '@/app/types/admin'
import CourseVideoManager from '@/app/components/organisms/admin/CourseVideoManager'

const COURSE_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'

const VIDEOS: AdminCourseVideo[] = [
  { id: 'v1', title: 'First Video', url: 'https://example.com/v1', thumbnail: '', position: 1 },
  { id: 'v2', title: 'Second Video', url: 'https://example.com/v2', thumbnail: '', position: 2 },
]

function rowTitles(): string[] {
  return screen.getAllByRole('listitem').map((li) => li.textContent ?? '')
}

function fireDragEnd(activeId: string | null, overId: string | null) {
  expect(dragEndHandler).not.toBeNull()
  act(() => {
    dragEndHandler!({
      active: activeId ? { id: activeId } : null,
      over: overId ? { id: overId } : null,
    })
  })
}

describe('CourseVideoManager drag reorder', () => {
  beforeEach(() => {
    dragEndHandler = null
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    cleanup()
  })

  it('reorders the draft when a row is dropped on another', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireDragEnd('v1', 'v2')

    expect(rowTitles()[0]).toContain('Second Video')
    expect(rowTitles()[1]).toContain('First Video')
    // Local-only: nothing hit the network.
    expect(fetch).not.toHaveBeenCalled()
  })

  it('ignores a drop outside the list or onto the same row', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireDragEnd('v1', null)
    fireDragEnd('v1', 'v1')

    expect(rowTitles()[0]).toContain('First Video')
    expect(rowTitles()[1]).toContain('Second Video')
  })

  it('ignores a drop whose ids are not in the draft', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireDragEnd('ghost', 'v2')
    fireDragEnd('v1', 'ghost')

    expect(rowTitles()[0]).toContain('First Video')
    expect(rowTitles()[1]).toContain('Second Video')
  })
})