'use client'

import { useEffect, useState } from 'react'

import type { VideoDraft } from '@/app/types/admin'
import Button from '@/app/components/atoms/Button'

/**
 * Edit an EXISTING video inside the course video draft (D6 of
 * project-planning/admin-course-details/PLAN.md). Like the rest of the
 * manager, this is draft-only: confirming hands the new values to the
 * parent, which updates the draft row — nothing is written until the
 * manager's Save posts `updatedVideos` through apply-draft. Not-yet-created
 * ("New") rows never open this modal; they are edited via NewVideoForm.
 *
 * Same modal shell and http(s) URL rule as VideoEditModal / NewVideoForm.
 */

export interface CourseVideoEditValues {
  title: string
  url: string
  thumbnail: string
}

interface CourseVideoEditModalProps {
  video: VideoDraft
  onClose: () => void
  onSaved: (values: CourseVideoEditValues) => void
}

/**
 * Admin-typed text must never be stored or rendered unvalidated: only
 * http(s) URLs pass, submitted in their normalised, encoded form (the same
 * sanitiser NewVideoForm uses). Returns '' for anything else.
 */
function safeHttpUrl(raw: string): string {
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    return encodeURI(parsed.href).replace(/%25([0-9a-f]{2})/gi, '%$1')
  } catch {
    return ''
  }
}

export default function CourseVideoEditModal({ video, onClose, onSaved }: CourseVideoEditModalProps) {
  const [title, setTitle] = useState(video.title)
  const [url, setUrl] = useState(video.url)
  const [thumbnail, setThumbnail] = useState(video.thumbnail)
  const [localError, setLocalError] = useState<string | null>(null)

  // Close on Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmedTitle = title.trim()
    const trimmedUrl = url.trim()
    if (!trimmedTitle) {
      setLocalError('Title is required')
      return
    }
    if (!trimmedUrl) {
      setLocalError('Video URL is required')
      return
    }
    const safeUrl = safeHttpUrl(trimmedUrl)
    if (!safeUrl) {
      setLocalError('Video URL must start with http:// or https://')
      return
    }
    const safeThumbnail = safeHttpUrl(thumbnail.trim())
    if (thumbnail.trim() && !safeThumbnail) {
      setLocalError('Thumbnail URL must start with http:// or https://')
      return
    }
    onSaved({ title: trimmedTitle, url: safeUrl, thumbnail: safeThumbnail })
    onClose()
  }

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) onClose()
  }

  const inputClass =
    'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-course-video-title"
      onClick={handleOverlayClick}
    >
      <div className="absolute inset-0 bg-[var(--color-overlay-gradient)]" />

      <div className="relative z-10 w-full max-w-md rounded-xl bg-[var(--color-white)] p-6 shadow-xl">
        <h2
          id="edit-course-video-title"
          className="text-lg font-semibold text-[var(--color-text-primary)]"
        >
          Edit video
        </h2>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">
          Changes apply to the draft — press Save changes to persist them.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div>
            <label htmlFor="edit-course-video-title-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Title
            </label>
            <input
              id="edit-course-video-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
              maxLength={200}
            />
          </div>

          <div>
            <label htmlFor="edit-course-video-url-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Video URL
            </label>
            <input
              id="edit-course-video-url-input"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="edit-course-video-thumbnail-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Thumbnail URL
            </label>
            <input
              id="edit-course-video-thumbnail-input"
              type="url"
              value={thumbnail}
              onChange={(e) => setThumbnail(e.target.value)}
              className={inputClass}
            />
          </div>

          {localError && (
            <p role="alert" className="text-sm text-[var(--color-error-text-light)]">
              {localError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}