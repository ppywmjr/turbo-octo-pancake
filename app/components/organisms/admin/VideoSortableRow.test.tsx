// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

vi.mock('@dnd-kit/sortable', () => ({
  useSortable: vi.fn(),
}))

import { useSortable } from '@dnd-kit/sortable'
import VideoSortableRow from '@/app/components/organisms/admin/VideoSortableRow'
import type { VideoDraft } from '@/app/types/admin'

const mockedUseSortable = vi.mocked(useSortable)

const VIDEO: VideoDraft = {
  key: 'v1',
  title: 'First Video',
  url: 'https://example.com/v1',
  thumbnail: 'https://example.com/v1.jpg',
}

type RowProps = Omit<React.ComponentProps<typeof VideoSortableRow>, 'video'>

function renderRow(props: Partial<RowProps> & { video?: VideoDraft } = {}) {
  const handlers = {
    onMoveUp: vi.fn(),
    onMoveDown: vi.fn(),
    onSetTeaser: vi.fn(),
    onUnsetTeaser: vi.fn(),
    onDetach: vi.fn(),
  }
  render(
    <VideoSortableRow
      video={props.video ?? VIDEO}
      index={props.index ?? 0}
      total={props.total ?? 2}
      isTeaser={props.isTeaser ?? false}
      disabled={props.disabled ?? false}
      {...handlers}
      {...(props.index !== undefined ? { index: props.index } : {})}
      {...(props.total !== undefined ? { total: props.total } : {})}
      {...(props.isTeaser !== undefined ? { isTeaser: props.isTeaser } : {})}
      {...(props.disabled !== undefined ? { disabled: props.disabled } : {})}
      {...(props.video !== undefined ? { video: props.video } : {})}
    />,
  )
  return handlers
}

function setDragState(isDragging: boolean, transform: { x: number; y: number } | null = null) {
  mockedUseSortable.mockReturnValue({
    attributes: { role: 'button', tabIndex: 0 },
    listeners: { onKeyDown: vi.fn() },
    setNodeRef: vi.fn(),
    transform: transform ? { ...transform, scaleX: 1, scaleY: 1 } : null,
    transition: isDragging ? 'transform 200ms ease' : null,
    isDragging,
    // Remaining useSortable fields are unused by the row.
  } as never)
}

describe('VideoSortableRow', () => {
  beforeEach(() => {
    setDragState(false)
  })

  afterEach(() => {
    vi.clearAllMocks()
    cleanup()
  })

  it('registers with dnd-kit under the video key and shows title, url and position', () => {
    renderRow({ index: 1, total: 3 })

    expect(mockedUseSortable).toHaveBeenCalledWith({ id: 'v1' })
    const row = screen.getByRole('listitem')
    expect(row.textContent).toContain('First Video')
    expect(row.textContent).toContain('https://example.com/v1')
    // Position comes from the draft index (index + 1).
    expect(row.textContent).toContain('2')
  })

  it('applies dragging styling and a transform while the row is being dragged', () => {
    setDragState(true, { x: 0, y: 24 })
    renderRow()

    const row = screen.getByRole('listitem')
    expect(row.className).toContain('border-[var(--color-brand)]')
    expect(row.style.transform).toContain('translate3d(0px, 24px, 0px)')
    expect(row.style.transition).toContain('transform 200ms')
  })

  it('uses the resting border and no transform when not dragging', () => {
    renderRow()

    const row = screen.getByRole('listitem')
    expect(row.className).toContain('border-[var(--color-surface-row-even)]')
    expect(row.style.transform).toBe('')
  })

  it('wires the row actions and disables move-up on the first row', () => {
    const handlers = renderRow()

    expect(
      (screen.getByLabelText('Move First Video up') as HTMLButtonElement).disabled,
    ).toBe(true)

    const down = screen.getByLabelText('Move First Video down')
    expect((down as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(down)
    fireEvent.click(screen.getByRole('button', { name: 'Set teaser' }))
    fireEvent.click(screen.getByRole('button', { name: 'Detach' }))

    expect(handlers.onMoveDown).toHaveBeenCalledTimes(1)
    expect(handlers.onMoveUp).not.toHaveBeenCalled()
    expect(handlers.onSetTeaser).toHaveBeenCalledTimes(1)
    expect(handlers.onDetach).toHaveBeenCalledTimes(1)
  })

  it('shows the teaser badge and an unset button on the teaser row', () => {
    const handlers = renderRow({ isTeaser: true })

    expect(screen.getByText('Teaser')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Unset teaser' }))
    expect(handlers.onUnsetTeaser).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Set teaser' })).toBeNull()
  })

  it('shows the New badge for not-yet-created rows', () => {
    renderRow({ video: { ...VIDEO, key: 'tmp', tempId: 'tmp', isNew: true } })

    expect(screen.getByText('New')).toBeDefined()
  })

  it('disables every action while saving', () => {
    renderRow({ index: 1, isTeaser: true, disabled: true })

    for (const name of [
      'Move First Video up',
      'Move First Video down',
      'Unset teaser',
      'Detach',
    ]) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true)
    }
  })
})