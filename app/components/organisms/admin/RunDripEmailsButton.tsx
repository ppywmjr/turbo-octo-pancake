'use client'

import { useState } from 'react'

import Button from '@/app/components/atoms/Button'

/**
 * Manually triggers the daily drip-release email pass — the same run the
 * GitHub Actions schedule performs twice daily. The backend pass is
 * idempotent (each subscriber is only emailed once per released video), so
 * triggering it early is safe; because a click does email real subscribers,
 * the action waits for an explicit Confirm step first (same inline-confirm
 * pattern as publishing a course).
 */

interface DripEmailRunResult {
  sent: number
  failed: number
  skipped: number
  dryRun: boolean
  courses: number
  subscriptions: number
}

export default function RunDripEmailsButton() {
  const [confirming, setConfirming] = useState(false)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setConfirming(false)
    setRunning(true)
    setResult(null)
    setError(null)
    try {
      const res = await fetch('/api/admin/drip-emails', { method: 'POST' })
      const body = (await res.json().catch(() => null)) as
        | { success?: boolean; error?: string; data?: DripEmailRunResult }
        | null
      if (!res.ok || !body?.data) {
        throw new Error(body?.error ?? `Request failed (${res.status})`)
      }
      const r = body.data
      setResult(
        r.dryRun
          ? `Dry run — ${r.sent} email${r.sent === 1 ? '' : 's'} would go out ` +
              `across ${r.courses} course${r.courses === 1 ? '' : 's'}.`
          : `Run finished: ${r.sent} sent, ${r.failed} failed, ${r.skipped} skipped ` +
              `(${r.courses} course${r.courses === 1 ? '' : 's'}, ` +
              `${r.subscriptions} subscription${r.subscriptions === 1 ? '' : 's'}).`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The drip email run failed')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="flex items-center gap-3 flex-wrap">
      {!confirming ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setResult(null)
            setError(null)
            setConfirming(true)
          }}
          disabled={running}
        >
          {running ? 'Running…' : 'Trigger daily video emails job now'}
        </Button>
      ) : (
        <>
          <span className="text-sm text-[var(--color-text-primary)]">
            Email every drip subscriber about videos released since the last
            run?
          </span>
          <Button variant="primary" size="sm" onClick={run} disabled={running}>
            {running ? 'Running…' : 'Confirm'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirming(false)}
            disabled={running}
          >
            Cancel
          </Button>
        </>
      )}
      {result && (
        <span role="status" className="text-sm text-[var(--color-text-muted)]">
          {result}
        </span>
      )}
      {error && (
        <span role="alert" className="text-sm text-red-600">
          {error}
        </span>
      )}
    </div>
  )
}