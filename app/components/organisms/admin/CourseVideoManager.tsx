'use client'

import { useEffect, useState } from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { restrictToVerticalAxis, restrictToParentElement } from '@dnd-kit/modifiers'

import type { AdminCourseVideo, UpdatedVideoDraft, VideoDraft } from '@/app/types/admin'
import Button from '@/app/components/atoms/Button'
import VideoSortableRow from '@/app/components/organisms/admin/VideoSortableRow'
import AddExistingVideoModal from '@/app/components/organisms/admin/AddExistingVideoModal'
import NewVideoForm from '@/app/components/organisms/admin/NewVideoForm'
import CourseVideoEditModal, { type CourseVideoEditValues } from '@/app/components/organisms/admin/CourseVideoEditModal'

/**
 * The course video manager — DRAFT editing (see
 * project-planning/admin-draft-video-editing/PLAN.md).
 *
 * Every action (drag reorder, up/down, add existing/new, detach, teaser,
 * edit) only mutates local draft state; nothing is written until **Save
 * changes** posts the complete desired state once to
 * /api/admin/courses/:id/apply-draft, which sequences the existing backend
 * endpoints. **Discard** restores the last saved state. A dirty draft warns
 * on page close (beforeunload).
 *
 * Editing an existing video (row Edit button → CourseVideoEditModal) changes
 * the draft row only; on Save, rows whose fields differ from the baseline go
 * out as `updatedVideos` (D6 of project-planning/admin-course-details/PLAN.md).
 *
 * Rules baked in from the plan's decisions:
 * - empty drafts cannot be saved (a course needs at least one video),
 * - detaching the teaser video auto-clears the teaser, surfaced as a notice,
 * - not-yet-created rows carry a "New" badge until Save maps their temp ids.
 */

interface CourseVideoManagerProps {
  courseId: string
  videos: AdminCourseVideo[]
  teaserVideoId: string | null
}

function toDraft(video: AdminCourseVideo): VideoDraft {
  return { key: video.id, title: video.title, url: video.url, thumbnail: video.thumbnail }
}

/** Dirty check: same rows (order, identity, content) and same teaser. */
function isDirty(draft: VideoDraft[], teaserDraft: string | null, baseline: VideoDraft[], teaserBaseline: string | null): boolean {
  if (teaserDraft !== teaserBaseline) return true
  if (draft.length !== baseline.length) return true
  return draft.some(
    (row, i) =>
      row.key !== baseline[i].key ||
      row.title !== baseline[i].title ||
      row.url !== baseline[i].url ||
      row.thumbnail !== baseline[i].thumbnail,
  )
}

export default function CourseVideoManager({
  courseId,
  videos: initialVideos,
  teaserVideoId: initialTeaserId,
}: CourseVideoManagerProps) {
  // Baseline = what is saved; draft = what the admin is editing.
  const [baseline, setBaseline] = useState<VideoDraft[]>(() => initialVideos.map(toDraft))
  const [draft, setDraft] = useState<VideoDraft[]>(() => initialVideos.map(toDraft))
  const [teaserBaseline, setTeaserBaseline] = useState<string | null>(initialTeaserId)
  const [teaserDraft, setTeaserDraft] = useState<string | null>(initialTeaserId)

  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [showAddExisting, setShowAddExisting] = useState(false)
  const [showAddNew, setShowAddNew] = useState(false)
  // Key of the draft row whose edit modal is open (null = closed).
  const [editingKey, setEditingKey] = useState<string | null>(null)

  const dirty = isDirty(draft, teaserDraft, baseline, teaserBaseline)
  const empty = draft.length === 0

  const sensors = useSensors(
    // A small activation distance keeps clicks on row buttons from starting
    // a drag (desktop priority), while touch still works via the pointer sensor.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  // Unsaved-changes warning while dirty (refresh/close only — in-app
  // navigation blocking is deliberately out of scope).
  useEffect(() => {
    if (!dirty) return
    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  // ── Local-only actions ──────────────────────────────────────────────────

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = draft.findIndex((v) => v.key === active.id)
    const newIndex = draft.findIndex((v) => v.key === over.id)
    if (oldIndex === -1 || newIndex === -1) return
    setDraft(arrayMove(draft, oldIndex, newIndex))
  }

  function move(index: number, delta: number) {
    const target = index + delta
    if (target < 0 || target >= draft.length) return
    setDraft(arrayMove(draft, index, target))
  }

  function detach(key: string) {
    setDraft((current) => current.filter((v) => v.key !== key))
    // Decision 4: detaching the teaser video auto-clears the teaser, surfaced.
    if (key === teaserDraft) {
      setTeaserDraft(null)
      setNotice('Teaser cleared — it was the video you removed.')
    }
  }

  function handleVideoAdded(video: AdminCourseVideo) {
    setDraft((current) => [...current, toDraft(video)])
  }

  function handleVideoEdited(key: string, values: CourseVideoEditValues) {
    setDraft((current) =>
      current.map((v) => (v.key === key ? { ...v, ...values } : v)),
    )
  }

  function handleNewVideoCreated(video: { title: string; url: string; thumbnail: string }) {
    // Not-yet-created row: creation is deferred to Save (temp id for now).
    const tempId = crypto.randomUUID()
    setDraft((current) => [
      ...current,
      { key: tempId, tempId, isNew: true, ...video },
    ])
  }

  function discard() {
    setDraft(baseline)
    setTeaserDraft(teaserBaseline)
    setError(null)
    setNotice(null)
    setShowAddExisting(false)
    setShowAddNew(false)
    setEditingKey(null)
  }

  // ── Save: one call, whole desired state ─────────────────────────────────

  async function save() {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const newVideos = draft
        .filter((v) => v.isNew)
        .map((v) => ({ tempId: v.tempId!, title: v.title, url: v.url, thumbnail: v.thumbnail }))
      // Existing rows whose fields drifted from the baseline are field edits
      // to persist via apply-draft's updatedVideos step.
      const updatedVideos: UpdatedVideoDraft[] = draft
        .filter((v) => !v.isNew)
        .flatMap((v) => {
          const base = baseline.find((b) => b.key === v.key)
          if (!base) return []
          if (base.title === v.title && base.url === v.url && base.thumbnail === v.thumbnail) {
            return []
          }
          return [{ videoId: v.key, title: v.title, url: v.url, thumbnail: v.thumbnail }]
        })
      const res = await fetch(`/api/admin/courses/${courseId}/apply-draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoIds: draft.map((v) => v.key),
          newVideos,
          teaserVideoId: teaserDraft,
          ...(updatedVideos.length > 0 ? { updatedVideos } : {}),
        }),
      })
      const json = (await res.json().catch(() => null)) as {
        error?: string
        failedStep?: string
        data?: {
          videoIds: string[]
          newVideoIdMap?: Record<string, string>
          teaserVideoId?: string | null
        }
      } | null
      if (!res.ok || !json?.data) {
        const step = json?.failedStep ? ` (step: ${json.failedStep})` : ''
        throw new Error(`${json?.error ?? 'Request failed'}${step} — your draft is intact, you can try again.`)
      }

      // Relabel new rows with their real ids and adopt the saved state.
      const map = json.data.newVideoIdMap ?? {}
      const saved: VideoDraft[] = draft.map((v) =>
        v.isNew && v.tempId && map[v.tempId]
          ? { key: map[v.tempId], title: v.title, url: v.url, thumbnail: v.thumbnail }
          : v,
      )
      const savedTeaser = json.data.teaserVideoId ?? null
      setBaseline(saved)
      setDraft(saved)
      setTeaserBaseline(savedTeaser)
      setTeaserDraft(savedTeaser)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the changes')
    } finally {
      setSaving(false)
    }
  }

  const saveDisabled = !dirty || empty || saving

  return (
    // Named region: the course page also renders the CourseDetailsForm with
    // its own Save/Discard/"Unsaved changes" controls — scoping keeps
    // role-based queries (and the e2e page object) unambiguous.
    <section aria-label="Video manager" className="flex flex-col gap-4">
      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="secondary" size="sm" onClick={() => setShowAddExisting(true)}>
          Add existing video
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setShowAddNew(true)}>
          Add new video
        </Button>
        <span className="flex-1" />
        {dirty && (
          <span className="text-sm text-[var(--color-text-muted)]" role="status">
            Unsaved changes
          </span>
        )}
        <Button variant="secondary" size="sm" onClick={discard} disabled={!dirty || saving}>
          Discard
        </Button>
        <Button variant="primary" size="sm" onClick={save} disabled={saveDisabled}>
          {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-error-border-light)] bg-[var(--color-error-bg-light)] px-4 py-3 text-sm text-[var(--color-error-text-light)]"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[var(--color-surface-row-even)] bg-[var(--color-white)] px-4 py-3 text-sm text-[var(--color-text-primary)]"
        >
          {notice}
        </div>
      )}

      {empty && dirty && (
        <p className="text-sm text-[var(--color-error-text-light)]" role="alert">
          A course needs at least one video — add or keep a video to save changes.
        </p>
      )}

      {empty ? (
        !dirty && (
          <p className="text-[var(--color-text-muted)]">
            No videos yet — add an existing video or create a new one.
          </p>
        )
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
          modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        >
          <SortableContext
            items={draft.map((v) => v.key)}
            strategy={verticalListSortingStrategy}
          >
            <ol className="flex flex-col gap-2" aria-label="Course videos">
              {draft.map((video, index) => (
                <VideoSortableRow
                  key={video.key}
                  video={video}
                  index={index}
                  total={draft.length}
                  isTeaser={video.key === teaserDraft}
                  disabled={saving}
                  onMoveUp={() => move(index, -1)}
                  onMoveDown={() => move(index, 1)}
                  onSetTeaser={() => {
                    setTeaserDraft(video.key)
                    setNotice(null)
                  }}
                  onUnsetTeaser={() => setTeaserDraft(null)}
                  onDetach={() => detach(video.key)}
                  onEdit={video.isNew ? undefined : () => setEditingKey(video.key)}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      {/* Mounted only while open — fresh state per open, no reset effects. */}
      {showAddExisting && (
        <AddExistingVideoModal
          attachedIds={draft.map((v) => v.key)}
          onClose={() => setShowAddExisting(false)}
          onAdded={handleVideoAdded}
        />
      )}
      {showAddNew && (
        <NewVideoForm
          onClose={() => setShowAddNew(false)}
          onCreated={handleNewVideoCreated}
        />
      )}
      {(() => {
        const editing = draft.find((v) => v.key === editingKey)
        if (!editing || editing.isNew) return null
        return (
          <CourseVideoEditModal
            video={editing}
            onClose={() => setEditingKey(null)}
            onSaved={(values) => handleVideoEdited(editing.key, values)}
          />
        )
      })()}
    </section>
  )
}