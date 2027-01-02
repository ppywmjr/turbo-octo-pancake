'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import type { AdminCourse, CourseDetailsDraft } from '@/app/types/admin'
import Button from '@/app/components/atoms/Button'

/**
 * Course details editing (project-planning/admin-course-details/PLAN.md).
 *
 * Save/Discard draft pattern, same as the video manager: the form holds a
 * local draft of the editable fields (D2 — teaser and drip-release config
 * are managed elsewhere); Save posts only the CHANGED fields once to
 * /api/admin/courses/:id, Discard reverts. Publishing a draft course
 * (false → true) requires an inline confirm step first (D5); unpublishing
 * does not.
 *
 * Unlisted (project-planning/unlisted-courses/PLAN.md): an unlisted course
 * is hidden from every catalogue list and reachable only via its direct
 * link. Hiding (false → true) gets an inline confirm (D5 here, D5 in the
 * unlisted plan); the switch is only available on published courses (D6),
 * and unpublishing clears the unlisted flag in the same draft so the save
 * never sends the invalid unlisted+draft combination.
 */

interface CourseDetailsFormProps {
  course: AdminCourse
}

function toDraft(course: AdminCourse): CourseDetailsDraft {
  return {
    title: course.title,
    description: course.description ?? '',
    thumbnail: course.thumbnail ?? '',
    sortOrder: course.sortOrder,
    isPublished: course.isPublished,
    isFree: course.isFree,
    isUnlisted: course.isUnlisted,
  }
}

/**
 * Only http(s) URLs are submitted (the BFF enforces the same rule); anything
 * else is rejected. Returns '' for invalid input.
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

function isDirty(draft: CourseDetailsDraft, baseline: CourseDetailsDraft): boolean {
  return (
    draft.title !== baseline.title ||
    draft.description !== baseline.description ||
    draft.thumbnail !== baseline.thumbnail ||
    draft.sortOrder !== baseline.sortOrder ||
    draft.isPublished !== baseline.isPublished ||
    draft.isFree !== baseline.isFree ||
    draft.isUnlisted !== baseline.isUnlisted
  )
}

export default function CourseDetailsForm({ course }: CourseDetailsFormProps) {
  const router = useRouter()
  const [baseline, setBaseline] = useState<CourseDetailsDraft>(() => toDraft(course))
  const [draft, setDraft] = useState<CourseDetailsDraft>(() => toDraft(course))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // D5: a draft→live publish waits for an explicit confirm before entering
  // the draft state. Same pattern for hiding a listed course (unlisted plan D5).
  const [confirmingPublish, setConfirmingPublish] = useState(false)
  const [confirmingUnlist, setConfirmingUnlist] = useState(false)
  const [copied, setCopied] = useState(false)

  const dirty = isDirty(draft, baseline)

  function handlePublishChange(checked: boolean) {
    if (checked && !draft.isPublished) {
      // false → true: ask first; the draft only changes on Confirm.
      setConfirmingPublish(true)
      return
    }
    setConfirmingPublish(false)
    if (!checked) {
      // Unpublishing also clears Unlisted: "unlisted + unpublished" is a
      // state the backend refuses (unlisted plan D6), and a draft is hidden
      // from everyone anyway, so there is nothing left to unlist.
      setConfirmingUnlist(false)
      setDraft((current) => ({ ...current, isPublished: false, isUnlisted: false }))
      return
    }
    setDraft((current) => ({ ...current, isPublished: checked }))
  }

  function handleUnlistedChange(checked: boolean) {
    if (checked && !draft.isUnlisted) {
      // Hiding from every list: ask first; the draft only changes on Confirm.
      setConfirmingUnlist(true)
      return
    }
    setConfirmingUnlist(false)
    setDraft((current) => ({ ...current, isUnlisted: checked }))
  }

  async function copyLink() {
    const url = `${window.location.origin}/courses/${course.id}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Could not copy the link to the clipboard')
    }
  }

  function discard() {
    setDraft(baseline)
    setConfirmingPublish(false)
    setConfirmingUnlist(false)
    setError(null)
    setNotice(null)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)

    const trimmedTitle = draft.title.trim()
    if (!trimmedTitle) {
      setError('Title is required')
      return
    }
    if (!Number.isInteger(draft.sortOrder) || draft.sortOrder < 0) {
      setError('Sort order must be a whole number of 0 or more')
      return
    }
    const trimmedThumbnail = draft.thumbnail.trim()
    if (trimmedThumbnail && !safeHttpUrl(trimmedThumbnail)) {
      setError('Thumbnail URL must start with http:// or https://')
      return
    }
    if (!trimmedThumbnail && baseline.thumbnail) {
      // The backend cannot clear a stored thumbnail (URL-only, optional).
      setError('Thumbnail cannot be cleared once set')
      return
    }

    // Only changed fields are sent — a no-op field is never rewritten.
    const patch: Record<string, unknown> = {}
    if (trimmedTitle !== baseline.title) patch.title = trimmedTitle
    if (draft.description !== baseline.description) patch.description = draft.description
    if (trimmedThumbnail !== baseline.thumbnail) {
      patch.thumbnail = safeHttpUrl(trimmedThumbnail)
    }
    if (draft.sortOrder !== baseline.sortOrder) patch.sortOrder = draft.sortOrder
    if (draft.isPublished !== baseline.isPublished) patch.isPublished = draft.isPublished
    if (draft.isFree !== baseline.isFree) patch.isFree = draft.isFree
    if (draft.isUnlisted !== baseline.isUnlisted) patch.isUnlisted = draft.isUnlisted

    setSaving(true)
    try {
      const res = await fetch(`/api/admin/courses/${course.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? `Request failed (${res.status})`)
      }
      const saved = {
        ...draft,
        title: trimmedTitle,
        thumbnail: trimmedThumbnail,
      }
      setBaseline(saved)
      setDraft(saved)
      setNotice('Course details saved.')
      // Re-render the server page so the header title / Draft badge follow.
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the course details')
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]'

  return (
    <section
      aria-labelledby="course-details-heading"
      className="rounded-2xl border border-[var(--color-surface-row-even)] bg-[var(--color-white)] p-5"
    >
      <h2
        id="course-details-heading"
        className="text-lg font-semibold text-[var(--color-text-primary)]"
      >
        Course details
      </h2>

      {/* noValidate: the form runs its own validation with admin-friendly
          messages; native bubbles would double up — and would silently block
          submit when a STORED thumbnail is malformed (the url input goes
          invalid), hiding the real error. */}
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
              onChange={(e) =>
                setDraft((c) => ({ ...c, sortOrder: e.target.value === '' ? NaN : Number(e.target.value) }))
              }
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
                onChange={(e) => handleUnlistedChange(e.target.checked)}
                disabled={saving || !draft.isPublished}
              />
              Unlisted (direct link only)
            </label>
            {!draft.isPublished && (
              <p className="text-xs text-[var(--color-text-muted)]">Publish the course first to unlist it.</p>
            )}
          </div>
        </div>

        {draft.isPublished && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label htmlFor="course-direct-link-input" className="text-sm font-medium text-[var(--color-text-primary)]">
              Direct link
            </label>
            <input
              id="course-direct-link-input"
              type="text"
              readOnly
              value={`/courses/${course.id}`}
              onFocus={(e) => e.currentTarget.select()}
              className={`${inputClass} sm:flex-1 bg-[var(--color-surface)]`}
            />
            <Button type="button" variant="secondary" size="sm" onClick={copyLink}>
              {copied ? 'Copied!' : 'Copy link'}
            </Button>
          </div>
        )}

        {confirmingPublish && (
          <div
            role="alertdialog"
            aria-label="Confirm publishing"
            className="rounded-xl border border-[var(--color-surface-row-even)] bg-[var(--color-surface)] px-4 py-3"
          >
            <p className="text-sm text-[var(--color-text-primary)]">
              Publish this course? It will become visible in the catalogue.
            </p>
            <div className="mt-2 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setConfirmingPublish(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setConfirmingPublish(false)
                  setDraft((c) => ({ ...c, isPublished: true }))
                }}
              >
                Publish
              </Button>
            </div>
          </div>
        )}

        {confirmingUnlist && (
          <div
            role="alertdialog"
            aria-label="Confirm unlisting"
            className="rounded-xl border border-[var(--color-surface-row-even)] bg-[var(--color-surface)] px-4 py-3"
          >
            <p className="text-sm text-[var(--color-text-primary)]">
              Hide this course from all lists? Only people with the direct link
              will be able to open it.
            </p>
            <div className="mt-2 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setConfirmingUnlist(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setConfirmingUnlist(false)
                  setDraft((c) => ({ ...c, isUnlisted: true }))
                }}
              >
                Hide
              </Button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-[var(--color-error-text-light)]">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-[var(--color-text-muted)]">
            {notice}
          </p>
        )}

        <div className="flex items-center gap-3">
          {dirty && (
            <span className="text-sm text-[var(--color-text-muted)]" role="status">
              Unsaved changes
            </span>
          )}
          <span className="flex-1" />
          <Button type="button" variant="secondary" size="sm" onClick={discard} disabled={!dirty || saving}>
            Discard
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={!dirty || saving}>
            {saving ? 'Saving…' : dirty ? 'Save details' : 'Saved'}
          </Button>
        </div>
      </form>
    </section>
  )
}