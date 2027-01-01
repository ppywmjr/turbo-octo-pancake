'use client'

import { useState } from 'react'

import type { AdminLibraryVideo } from '@/app/types/admin'
import VideoEditModal from '@/app/components/organisms/admin/VideoEditModal'

/**
 * The video library list: search + detached-only filter (plain GET form —
 * works without JS, server-rendered results) and per-row edit via
 * VideoEditModal (PATCH /api/admin/videos/:id).
 */

interface VideoLibraryProps {
  videos: AdminLibraryVideo[]
  query: string
  detachedOnly: boolean
  /** True when the backend could not be reached — the list is then empty. */
  loadFailed: boolean
}

export default function VideoLibrary({
  videos: initialVideos,
  query,
  detachedOnly,
  loadFailed,
}: VideoLibraryProps) {
  const [videos, setVideos] = useState<AdminLibraryVideo[]>(initialVideos)
  const [editing, setEditing] = useState<AdminLibraryVideo | null>(null)

  // Keep in sync when the server re-renders with new search params.
  const [lastKey, setLastKey] = useState(`${query}|${detachedOnly}`)
  const currentKey = `${query}|${detachedOnly}`
  if (currentKey !== lastKey) {
    setLastKey(currentKey)
    setVideos(initialVideos)
  }

  function handleUpdated(updated: AdminLibraryVideo) {
    setVideos((current) =>
      current.map((v) => (v.id === updated.id ? { ...v, ...updated } : v)),
    )
    setEditing(null)
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Search + filter: a plain GET form so it works without client JS. */}
      <form method="get" className="flex items-center gap-3 flex-wrap">
        <label htmlFor="library-search" className="sr-only">
          Search videos by title
        </label>
        <input
          id="library-search"
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search by title…"
          className="w-64 max-w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]"
        />
        <label className="flex items-center gap-2 text-sm text-[var(--color-text-primary)]">
          <input
            type="checkbox"
            name="detached"
            value="true"
            defaultChecked={detachedOnly}
            className="accent-[var(--color-brand)]"
          />
          Detached only (on no course)
        </label>
        <button
          type="submit"
          className="px-4 py-2 rounded-full bg-[var(--color-brand)] text-sm font-bold text-black cursor-pointer hover:bg-[var(--color-brand-hover)]"
        >
          Filter
        </button>
      </form>

      {loadFailed && (
        <p role="alert" className="text-sm text-[var(--color-error-text-light)]">
          The video library could not be loaded.
        </p>
      )}

      {!loadFailed && videos.length === 0 && (
        <p className="text-[var(--color-text-muted)]">
          {detachedOnly
            ? 'No detached videos — every video is on at least one course.'
            : 'No videos found.'}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {videos.map((video) => (
          <li
            key={video.id}
            className="flex items-center gap-3 rounded-2xl border border-[var(--color-surface-row-even)] bg-[var(--color-white)] px-4 py-3"
          >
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
                {video.courseCount === 0 && (
                  <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide rounded-full px-2 py-0.5 bg-[var(--color-surface-row-even)] text-[var(--color-text-muted)]">
                    Detached
                  </span>
                )}
              </p>
              <p className="text-xs text-[var(--color-text-muted)] truncate">
                {video.courseCount === 0
                  ? video.url
                  : `On: ${video.courses.map((c) => c.title).join(', ')}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditing(video)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] hover:bg-[var(--color-surface)] cursor-pointer shrink-0"
            >
              Edit
            </button>
          </li>
        ))}
      </ul>

      {editing && (
        <VideoEditModal
          video={editing}
          onClose={() => setEditing(null)}
          onUpdated={handleUpdated}
        />
      )}
    </div>
  )
}