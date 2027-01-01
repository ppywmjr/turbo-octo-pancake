'use client'

import { useEffect, useState } from 'react'

import { getYouTubeVideoId } from '@/app/lib/youtube'
import Button from '@/app/components/atoms/Button'

/**
 * "Add new video" modal — DRAFT edition: the form only validates and hands
 * the values to the parent, which appends a not-yet-created row ("New" badge)
 * to the draft. Creation happens on the manager's Save (the BFF creates and
 * attaches in one backend call), so cancelling costs nothing and no orphan
 * library rows are left behind.
 */

export interface NewVideoValues {
  title: string
  url: string
  thumbnail: string
}

interface NewVideoFormProps {
  onClose: () => void
  onCreated: (video: NewVideoValues) => void
}

function derivedThumbnail(url: string): string {
  const ytId = getYouTubeVideoId(url)
  return ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : ''
}

/**
 * Admin-typed text (DOM input values) must never reach the DOM or be stored
 * unvalidated (CodeQL js/xss-through-dom). Only http(s) URLs pass; anything
 * else (javascript:, data:, malformed) is rejected. The returned value is the
 * URL's normalised, encoded form — encodeURI is a sanitiser CodeQL recognises
 * — so the raw input string never flows onward. The replace undoes any
 * double-encoding of pre-existing escapes (%20 -> %2520 -> %20), keeping
 * signed CDN URLs intact.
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

export default function NewVideoForm({ onClose, onCreated }: NewVideoFormProps) {
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [thumbnail, setThumbnail] = useState('')
  const [thumbnailTouched, setThumbnailTouched] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  // Close on Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Auto-derive the thumbnail from the URL until the admin overrides it.
  const effectiveThumbnail = thumbnailTouched ? thumbnail : derivedThumbnail(url)
  // The input keeps the raw text for editing; only validated http(s) URLs
  // are rendered as the preview.
  const thumbnailPreview = safeHttpUrl(effectiveThumbnail)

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
    // The URL is stored and later rendered (row link/preview) — enforce the
    // same http(s) rule as the thumbnail, and submit the normalised form.
    const safeUrl = safeHttpUrl(trimmedUrl)
    if (!safeUrl) {
      setLocalError('Video URL must start with http:// or https://')
      return
    }
    onCreated({
      title: trimmedTitle,
      url: safeUrl,
      thumbnail: safeHttpUrl(effectiveThumbnail),
    })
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
      aria-labelledby="new-video-title"
      onClick={handleOverlayClick}
    >
      <div className="absolute inset-0 bg-[var(--color-overlay-gradient)]" />

      <div className="relative z-10 w-full max-w-md rounded-xl bg-[var(--color-white)] p-6 shadow-xl">
        <h2
          id="new-video-title"
          className="text-lg font-semibold text-[var(--color-text-primary)]"
        >
          Add new video
        </h2>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div>
            <label htmlFor="new-video-title-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Title
            </label>
            <input
              id="new-video-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
              maxLength={200}
            />
          </div>

          <div>
            <label htmlFor="new-video-url-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Video URL
            </label>
            <input
              id="new-video-url-input"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="new-video-thumbnail-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Thumbnail URL <span className="text-[var(--color-text-muted)] font-normal">(optional)</span>
            </label>
            <input
              id="new-video-thumbnail-input"
              type="url"
              value={effectiveThumbnail}
              onChange={(e) => {
                setThumbnailTouched(true)
                setThumbnail(e.target.value)
              }}
              className={inputClass}
              placeholder="Auto-derived from a YouTube URL"
            />
            {/* codeql[js/xss-through-dom] — reviewed false positive. An <img src>
                is a plain attribute set via setAttribute: no HTML parsing sink
                exists here (no innerHTML/insertAdjacentHTML/document.write), and
                safeHttpUrl() restricts the value to normalised http(s) URLs, so
                no DOM text is ever reinterpreted as HTML. */}
            {thumbnailPreview && (
              // codeql[js/xss-through-dom] — see justification above: attribute,
              // not an HTML sink; normalised http(s)-only via safeHttpUrl().
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnailPreview}
                alt="Thumbnail preview"
                className="mt-2 h-20 w-32 object-cover rounded-lg bg-[var(--color-surface)]"
              />
            )}
          </div>

          {localError && (
            <p className="text-xs text-[var(--color-error-text-light)]" role="alert">
              {localError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3">
            <Button type="button" variant="secondary" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md">
              Add to draft
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}