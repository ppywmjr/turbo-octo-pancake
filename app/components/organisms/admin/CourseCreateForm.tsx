'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import Button from '@/app/components/atoms/Button'

/**
 * Course creation form for /admin/courses/new
 * (project-planning/unlisted-courses/PLAN.md, D8).
 *
 * Same field set and visual language as CourseDetailsForm, but this is a
 * create flow: one POST to /api/admin/courses, and on success the router
 * navigates to /admin/courses/:id — the full course page, where the video
 * manager becomes available (until then the /new page shows it disabled).
 *
 * The Unlisted switch follows D6/D8: only meaningful on a published course,
 * so it stays disabled (with the same hint) until Published is checked.
 */

interface CreateDraft {
  title: string
  description: string
  thumbnail: string
  sortOrder: string
  isPublished: boolean
  isFree: boolean
  isUnlisted: boolean
}

const INITIAL: CreateDraft = {
  title: '',
  description: '',
  thumbnail: '',
  sortOrder: '0',
  isPublished: false,
  isFree: false,
  isUnlisted: false,
}

/**
 * Only http(s) URLs are submitted (the BFF enforces the same rule); anything
 * else is rejected. Returns '' for invalid input. Mirrors CourseDetailsForm.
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

export default function CourseCreateForm() {
  const router = useRouter()
  const [draft, setDraft] = useState<CreateDraft>(INITIAL)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handlePublishChange(checked: boolean) {
    // Unpublishing also clears Unlisted: "unlisted + unpublished" is a state
    // the backend refuses (unlisted-courses PLAN, D6).
    setDraft((current) =>
      checked
        ? { ...current, isPublished: true }
        : { ...current, isPublished: false, isUnlisted: false },
    )
  }

  function discard() {
    setDraft(INITIAL)
    setError(null)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    const trimmedTitle = draft.title.trim()
    if (!trimmedTitle) {
      setError('Title is required')
      return
    }
    const rawSortOrder = draft.sortOrder.trim()
    // '' must not silently become 0 (Number('') === 0).
    const sortOrder = rawSortOrder === '' ? NaN : Number(rawSortOrder)
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      setError('Sort order must be a whole number of 0 or more')
      return
    }
    const trimmedThumbnail = draft.thumbnail.trim()
    if (trimmedThumbnail && !safeHttpUrl(trimmedThumbnail)) {
      setError('Thumbnail URL must start with http:// or https://')
      return
    }

    setSaving(true)
    try {
      const res = await fetch('/api/admin/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: trimmedTitle,
          description: draft.description,
          ...(trimmedThumbnail ? { thumbnail: safeHttpUrl(trimmedThumbnail) } : {}),
          sortOrder,
          isPublished: draft.isPublished,
          isFree: draft.isFree,
          isUnlisted: draft.isUnlisted,
        }),
      })
      const body = (await res.json().catch(() => null)) as
        | { error?: string; data?: { id?: string } }
        | null
      if (!res.ok) {
        throw new Error(body?.error ?? `Request failed (${res.status})`)
      }
      const newId = body?.data?.id
      if (!newId) {
        throw new Error('The server did not return the new course id')
      }
      // Land on the full course page — the video manager lives there and is
      // only available once the course exists.
      router.push(`/admin/courses/${newId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the course')
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]'

  return (
    <section
      aria-labelledby="course-create-heading"
      className="rounded-2xl border border-[var(--color-surface-row-even)] bg-[var(--color-white)] p-5"
    >
      <h2
        id="course-create-heading"
        className="text-lg font-semibold text-[var(--color-text-primary)]"
      >
        Course details
      </h2>

      <form onSubmit={save} noValidate className="mt-4 flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="course-title-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Course title
            </label>
            <input
              id="course-title-input"
              type="text"
              value={draft.title}
              onChange={(e) => setDraft((c) => ({ ...c, title: e.target.value }))}
              disabled={saving}
              className={inputClass}
              maxLength={200}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="course-description-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Course description
            </label>
            <textarea
              id="course-description-input"
              value={draft.description}
              onChange={(e) => setDraft((c) => ({ ...c, description: e.target.value }))}
              disabled={saving}
              rows={3}
              className={inputClass}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="course-thumbnail-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Course thumbnail URL
            </label>
            <input
              id="course-thumbnail-input"
              type="url"
              value={draft.thumbnail}
              onChange={(e) => setDraft((c) => ({ ...c, thumbnail: e.target.value }))}
              disabled={saving}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="course-sort-order-input" className="mb-1 block text-sm font-medium text-[var(--color-text-primary)]">
              Course sort order
            </label>
            <input
              id="course-sort-order-input"
              type="number"
              min={0}
              step={1}
              value={draft.sortOrder}
              onChange={(e) => setDraft((c) => ({ ...c, sortOrder: e.target.value }))}
              disabled={saving}
              className={inputClass}
              aria-describedby="course-sort-order-hint"
            />
            <p
              id="course-sort-order-hint"
              className="mt-1 text-xs text-[var(--color-text-muted)]"
            >
              Controls the order courses appear in the catalogue — lower
              numbers come first. Courses with the same sort order appear
              oldest first.
            </p>
          </div>

          <div className="flex flex-col justify-end gap-2">
            <label className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
              <input
                type="checkbox"
                checked={draft.isPublished}
                onChange={(e) => handlePublishChange(e.target.checked)}
                disabled={saving}
              />
              Published
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
              <input
                type="checkbox"
                checked={draft.isFree}
                onChange={(e) => setDraft((c) => ({ ...c, isFree: e.target.checked }))}
                disabled={saving}
              />
              Free course
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
              <input
                type="checkbox"
                aria-label="Unlisted"
                checked={draft.isUnlisted}
                onChange={(e) => setDraft((c) => ({ ...c, isUnlisted: e.target.checked }))}
                disabled={saving || !draft.isPublished}
              />
              Unlisted (direct link only)
            </label>
            {!draft.isPublished && (
              <p className="text-xs text-[var(--color-text-muted)]">Publish the course first to unlist it.</p>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-[var(--color-error-text-light)]">
            {error}
          </p>
        )}

        <div className="flex items-center gap-3">
          <span className="flex-1" />
          <Button type="button" variant="secondary" size="sm" onClick={discard} disabled={saving}>
            Discard
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={saving}>
            {saving ? 'Creating…' : 'Create course'}
          </Button>
        </div>
      </form>
    </section>
  )
}