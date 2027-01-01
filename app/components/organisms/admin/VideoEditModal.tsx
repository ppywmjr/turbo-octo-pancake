'use client'

import { useEffect, useState } from 'react'

import type { AdminLibraryVideo } from '@/app/types/admin'
import Button from '@/app/components/atoms/Button'

/**
 * Edit a library video (title / URL / thumbnail) — PATCH
 * /api/admin/videos/:id. The same modal shell as the other admin modals.
 */

interface VideoEditModalProps {
  video: AdminLibraryVideo
  onClose: () => void
  onUpdated: (video: AdminLibraryVideo) => void
}

export default function VideoEditModal({ video, onClose, onUpdated }: VideoEditModalProps) {
  const [title, setTitle] = useState(video.title)
  const [url, setUrl] = useState(video.url)
  const [thumbnail, setThumbnail] = useState(video.thumbnail)
  const [submitting, setSubmitting] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  // Close on Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmedTitle = title.trim()
    const trimmedUrl = url.trim()
    if (!trimmedTitle || !trimmedUrl) {
      setLocalError('Title and URL are required')
      return
    }

    setSubmitting(true)
    setLocalError(null)
    try {
      const res = await fetch(`/api/admin/videos/${video.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: trimmedTitle,
          url: trimmedUrl,
          thumbnail: thumbnail.trim(),
        }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? `Request failed (${res.status})`)
      }
      const json = (await res.json()) as { data?: Partial<AdminLibraryVideo> }
      onUpdated({ ...video, ...(json.data ?? {}), title: trimmedTitle, url: trimmedUrl })
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not save the video')
    } finally {
      setSubmitting(false)
    }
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
      aria-labelledby="edit-video-title"
      onClick={handleOverlayClick}
    >
      <div className="absolute inset-0 bg-[var(--color-overlay-gradient)]" />

      <div className="relative z-10 w-full max-w-md rounded-xl bg-[var(--color-white)] p-6 shadow-xl">
        <h2
          id="edit-video-title"
          className="text-lg font-semibold text-[var(--color-text-primary)]"
        >
          Edit video
        </h2>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div>
            <label htmlFor="edit-video-title-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Title
            </label>
            <input
              id="edit-video-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
              className={inputClass}
              maxLength={200}
            />
          </div>

          <div>
            <label htmlFor="edit-video-url-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Video URL
            </label>
            <input
              id="edit-video-url-input"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={submitting}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="edit-video-thumbnail-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Thumbnail URL
            </label>
            <input
              id="edit-video-thumbnail-input"
              type="url"
              value={thumbnail}
              onChange={(e) => setThumbnail(e.target.value)}
              disabled={submitting}
              className={inputClass}
            />
          </div>

          {localError && (
            <p className="text-xs text-[var(--color-error-text-light)]" role="alert">
              {localError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3">
            <Button type="button" variant="secondary" size="md" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={submitting}>
              {submitting ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}