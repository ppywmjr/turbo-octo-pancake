'use client'

import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

import type { VideoDraft } from '@/app/types/admin'

/**
 * One row of the course video draft: drag handle (pointer + keyboard via
 * dnd-kit), position number, thumbnail, title/URL, and the per-row actions —
 * set/unset teaser, move up/down (the no-drag fallback, and the most precise
 * way to reorder on touch), detach, and edit (existing videos only — the
 * parent opens CourseVideoEditModal and the edit lands in the draft).
 *
 * Draft-aware: rows may be not-yet-created ("New" badge); positions come from
 * the draft index, not the server.
 */

interface VideoSortableRowProps {
  video: VideoDraft
  index: number
  total: number
  isTeaser: boolean
  disabled: boolean
  onMoveUp: () => void
  onMoveDown: () => void
  onSetTeaser: () => void
  onUnsetTeaser: () => void
  onDetach: () => void
  /** Opens the draft edit modal. Omitted for not-yet-created rows. */
  onEdit?: () => void
}

const ACTION_CLASS =
  'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'

export default function VideoSortableRow({
  video,
  index,
  total,
  isTeaser,
  disabled,
  onMoveUp,
  onMoveDown,
  onSetTeaser,
  onUnsetTeaser,
  onDetach,
  onEdit,
}: VideoSortableRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: video.key })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={[
        'flex items-center gap-3 rounded-2xl border bg-[var(--color-white)] px-3 py-2.5',
        isDragging
          ? 'border-[var(--color-brand)] shadow-lg z-10'
          : 'border-[var(--color-surface-row-even)]',
      ].join(' ')}
    >
      {/* Drag handle — the only drag affordance, so row buttons never start a
          drag. Keyboard: focus the handle and use the arrow keys. */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${video.title}`}
        className="shrink-0 p-1.5 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-text-primary)] cursor-grab active:cursor-grabbing touch-none"
      >
        <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true">
          <circle cx="4" cy="3" r="1.6" />
          <circle cx="10" cy="3" r="1.6" />
          <circle cx="4" cy="9" r="1.6" />
          <circle cx="10" cy="9" r="1.6" />
          <circle cx="4" cy="15" r="1.6" />
          <circle cx="10" cy="15" r="1.6" />
        </svg>
      </button>

      <span className="shrink-0 w-7 text-center text-sm font-semibold text-[var(--color-text-muted)]">
        {index + 1}
      </span>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={video.thumbnail}
        alt=""
        className="hidden sm:block h-12 w-20 object-cover rounded-lg bg-[var(--color-surface)] shrink-0"
        loading="lazy"
      />

      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate flex items-center gap-2">
          <span className="truncate">{video.title}</span>
          {video.isNew && (
            <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide rounded-full px-2 py-0.5 bg-[var(--color-surface-row-even)] text-[var(--color-text-muted)]">
              New
            </span>
          )}
          {isTeaser && (
            <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide rounded-full px-2 py-0.5 bg-[var(--color-brand)]/25 text-[var(--color-text-primary)]">
              Teaser
            </span>
          )}
        </p>
        <p className="text-xs text-[var(--color-text-muted)] truncate">{video.url}</p>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onMoveUp}
          disabled={disabled || index === 0}
          aria-label={`Move ${video.title} up`}
          className={`${ACTION_CLASS} text-[var(--color-text-muted)] hover:bg-[var(--color-surface)]`}
        >
          ↑
        </button>
        <button
          type="button"
          onClick={onMoveDown}
          disabled={disabled || index === total - 1}
          aria-label={`Move ${video.title} down`}
          className={`${ACTION_CLASS} text-[var(--color-text-muted)] hover:bg-[var(--color-surface)]`}
        >
          ↓
        </button>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            disabled={disabled}
            aria-label={`Edit ${video.title}`}
            className={`${ACTION_CLASS} text-[var(--color-text-muted)] hover:bg-[var(--color-surface)]`}
          >
            Edit
          </button>
        )}
        {isTeaser ? (
          <button
            type="button"
            onClick={onUnsetTeaser}
            disabled={disabled}
            className={`${ACTION_CLASS} text-[var(--color-text-muted)] hover:bg-[var(--color-surface)]`}
          >
            Unset teaser
          </button>
        ) : (
          <button
            type="button"
            onClick={onSetTeaser}
            disabled={disabled}
            className={`${ACTION_CLASS} text-[var(--color-text-muted)] hover:bg-[var(--color-surface)]`}
          >
            Set teaser
          </button>
        )}
        <button
          type="button"
          onClick={onDetach}
          disabled={disabled}
          className={`${ACTION_CLASS} text-[var(--color-error-text-light)] hover:bg-[var(--color-error-bg-light)]`}
        >
          Detach
        </button>
      </div>
    </li>
  )
}