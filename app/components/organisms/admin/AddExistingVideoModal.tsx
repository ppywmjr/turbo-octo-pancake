'use client'

import { useEffect, useState } from 'react'

import type { AdminCourseVideo, AdminLibraryVideo } from '@/app/types/admin'
import Button from '@/app/components/atoms/Button'

/**
 * "Add existing video" modal: debounced title search over the video library
 * (GET /api/admin/videos — read-only). Picking a video adds it to the local
 * draft (the parent appends the row); nothing is written until the manager's
 * Save. Videos already in the draft are listed but disabled. Follows the
 * ActivationCodeModal overlay pattern.
 */

interface AddExistingVideoModalProps {
  /** Keys already in the draft — shown disabled. */
  attachedIds: string[]
  onClose: () => void
  onAdded: (video: AdminCourseVideo) => void
}

const SEARCH_DEBOUNCE_MS = 300

export default function AddExistingVideoModal({
  attachedIds,
  onClose,
  onAdded,
}: AddExistingVideoModalProps) {
  // The parent mounts this modal only while open, so initial state *is* the
  // reset state — no reset effect needed.
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<AdminLibraryVideo[]>([])
  const [searching, setSearching] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  // Close on Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Debounced library search.
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const params = new URLSearchParams({ limit: '20' })
        if (query.trim()) params.set('search', query.trim())
        const res = await fetch(`/api/admin/videos?${params.toString()}`, { signal: controller.signal })
        if (!res.ok) throw new Error(`Search failed (${res.status})`)
        const json = (await res.json()) as { data?: AdminLibraryVideo[] } | AdminLibraryVideo[]
        setResults(Array.isArray(json) ? json : (json.data ?? []))
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setLocalError(err instanceof Error ? err.message : 'Search failed')
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false)
      }
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [query])

  /** Draft-local: hand the pick to the parent, which appends a row.
   *  Nothing is written to the course until the manager's Save. */
  function attach(video: AdminLibraryVideo) {
    onAdded({
      id: video.id,
      title: video.title,
      url: video.url,
      thumbnail: video.thumbnail,
      position: 0,
    })
    onClose()
  }

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-existing-video-title"
      onClick={handleOverlayClick}
    >
      <div className="absolute inset-0 bg-[var(--color-overlay-gradient)]" />

      <div className="relative z-10 w-full max-w-lg rounded-xl bg-[var(--color-white)] p-6 shadow-xl max-h-[85vh] flex flex-col">
        <h2
          id="add-existing-video-title"
          className="text-lg font-semibold text-[var(--color-text-primary)]"
        >
          Add existing video
        </h2>

        <label htmlFor="video-search-input" className="sr-only">
          Search videos by title
        </label>
        <input
          id="video-search-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title…"
          className="mt-4 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]"
        />

        <div className="mt-3 overflow-y-auto flex-1 -mx-2 px-2" role="list" aria-label="Search results">
          {searching && results.length === 0 && (
            <p className="text-sm text-[var(--color-text-muted)] py-4">Searching…</p>
          )}
          {!searching && results.length === 0 && (
            <p className="text-sm text-[var(--color-text-muted)] py-4">
              No videos found{query.trim() ? ` for “${query.trim()}”` : ''}.
            </p>
          )}
          {results.map((video) => {
            const attached = attachedIds.includes(video.id)
            return (
              <div
                key={video.id}
                role="listitem"
                className="flex items-center gap-3 py-2.5 border-b border-[var(--color-surface)] last:border-b-0"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={video.thumbnail}
                  alt=""
                  className="h-10 w-16 object-cover rounded-lg bg-[var(--color-surface)] shrink-0"
                  loading="lazy"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                    {video.title}
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)] truncate">
                    {video.courseCount === 0
                      ? 'Not on any course'
                      : `On ${video.courses.map((c) => c.title).join(', ')}`}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={attached ? 'secondary' : 'primary'}
                  disabled={attached}
                  onClick={() => attach(video)}
                >
                  {attached ? 'Added' : 'Add'}
                </Button>
              </div>
            )
          })}
        </div>

        {localError && (
          <p className="mt-2 text-xs text-[var(--color-error-text-light)]" role="alert">
            {localError}
          </p>
        )}

        <div className="mt-4 flex items-center justify-end">
          <Button type="button" variant="secondary" size="md" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  )
}