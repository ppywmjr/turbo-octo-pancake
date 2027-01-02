'use client'

import { useState } from 'react'

import type { DripEmailTemplateEntry } from '@/app/types/admin'

/**
 * Per-day Resend dashboard templates for a daily-drip course's release
 * emails. Each row maps a release day to a Resend template id: days with a
 * saved id send that dashboard template (with the variables courseTitle,
 * videoTitle, dayNumber and totalVideos); days without one fall back to the
 * built-in inline announcement email.
 *
 * The Resend template's name/alias is irrelevant here — the send API works
 * by template id (e.g. "tmpl_..."), which is what gets stored.
 */

interface DripEmailTemplatesProps {
  courseId: string
  /** Number of release days (videoReleaseDayCount, or the video count). */
  dayCount: number
  templates: DripEmailTemplateEntry[]
}

interface RowStatus {
  saving: boolean
  error: string | null
  notice: string | null
}

const IDLE: RowStatus = { saving: false, error: null, notice: null }

export default function DripEmailTemplates({
  courseId,
  dayCount,
  templates,
}: DripEmailTemplatesProps) {
  const [baseline, setBaseline] = useState<Record<number, string>>(() =>
    Object.fromEntries(templates.map((t) => [t.dayIndex, t.resendTemplateId])),
  )
  const [draft, setDraft] = useState<Record<number, string>>(() =>
    Object.fromEntries(templates.map((t) => [t.dayIndex, t.resendTemplateId])),
  )
  const [status, setStatus] = useState<Record<number, RowStatus>>({})

  function setRowStatus(dayIndex: number, next: RowStatus) {
    setStatus((current) => ({ ...current, [dayIndex]: next }))
  }

  // The Save/Clear buttons are disabled while their row is saving (and Save
  // while the value is unchanged/empty), so no guard is needed here — the
  // disabled state is the single gate.
  async function save(dayIndex: number) {
    const value = (draft[dayIndex] ?? '').trim()
    setRowStatus(dayIndex, { saving: true, error: null, notice: null })
    try {
      const res = await fetch(`/api/admin/courses/${courseId}/drip-templates/${dayIndex}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resendTemplateId: value }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? `Request failed (${res.status})`)
      }
      setBaseline((current) => ({ ...current, [dayIndex]: value }))
      setDraft((current) => ({ ...current, [dayIndex]: value }))
      setRowStatus(dayIndex, { saving: false, error: null, notice: 'Saved.' })
    } catch (err) {
      setRowStatus(dayIndex, {
        saving: false,
        error: err instanceof Error ? err.message : 'Could not save the template',
        notice: null,
      })
    }
  }

  async function clear(dayIndex: number) {
    setRowStatus(dayIndex, { saving: true, error: null, notice: null })
    try {
      const res = await fetch(`/api/admin/courses/${courseId}/drip-templates/${dayIndex}`, {
        method: 'DELETE',
      })
      if (!res.ok && res.status !== 404) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? `Request failed (${res.status})`)
      }
      setBaseline((current) => {
        const next = { ...current }
        delete next[dayIndex]
        return next
      })
      setDraft((current) => {
        const next = { ...current }
        delete next[dayIndex]
        return next
      })
      setRowStatus(dayIndex, {
        saving: false,
        error: null,
        notice: 'Cleared — this day uses the default email.',
      })
    } catch (err) {
      setRowStatus(dayIndex, {
        saving: false,
        error: err instanceof Error ? err.message : 'Could not clear the template',
        notice: null,
      })
    }
  }

  const inputClass =
    'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]'

  return (
    <section
      aria-labelledby="drip-email-templates-heading"
      className="rounded-2xl border border-[var(--color-surface-row-even)] bg-[var(--color-white)] p-5"
    >
      <h2
        id="drip-email-templates-heading"
        className="text-lg font-semibold text-[var(--color-text-primary)]"
      >
        Drip email templates
      </h2>
      <p className="mt-1 text-sm text-[var(--color-text-muted)]">
        Paste a Resend dashboard template id for each release day. Days without
        one send the default announcement email. Templates receive the variables{' '}
        <code>courseTitle</code>, <code>videoTitle</code>, <code>dayNumber</code> and{' '}
        <code>totalVideos</code>.
      </p>

      {dayCount === 0 ? (
        <p className="mt-4 text-sm text-[var(--color-text-muted)]">
          This course has no videos yet — templates can be set once it has
          release days.
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {Array.from({ length: dayCount }, (_, dayIndex) => {
            const value = draft[dayIndex] ?? ''
            const savedId = baseline[dayIndex]
            const dirty = value.trim() !== (savedId ?? '')
            const row = status[dayIndex] ?? IDLE
            return (
              <div
                key={dayIndex}
                className="grid items-start gap-2 sm:grid-cols-[7rem_1fr_auto_auto]"
              >
                <span className="pt-2 text-sm font-medium text-[var(--color-text-primary)]">
                  Day {dayIndex + 1}
                </span>
                <div>
                  <input
                    type="text"
                    aria-label={`Resend template id for day ${dayIndex + 1}`}
                    value={value}
                    onChange={(e) =>
                      setDraft((current) => ({ ...current, [dayIndex]: e.target.value }))
                    }
                    disabled={row.saving}
                    placeholder="tmpl_…"
                    maxLength={200}
                    className={inputClass}
                  />
                  {row.error && (
                    <p role="alert" className="mt-1 text-sm text-red-600">
                      {row.error}
                    </p>
                  )}
                  {!row.error && row.notice && (
                    <p className="mt-1 text-sm text-[var(--color-text-muted)]">{row.notice}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => save(dayIndex)}
                  disabled={row.saving || !dirty || !value.trim()}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium disabled:opacity-50"
                >
                  {row.saving ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => clear(dayIndex)}
                  disabled={row.saving || savedId === undefined}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium disabled:opacity-50"
                >
                  Clear
                </button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}