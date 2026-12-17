'use client'

import { useEffect, useRef, useState } from 'react'
import Button from '@/app/components/atoms/Button'

/**
 * "Proceed to payment" button — starts Stripe Checkout via the BFF
 * (`POST /api/plans/[planId]/checkout`) and redirects to the returned
 * checkout URL.
 *
 * With `autoStart`, checkout begins as soon as the component mounts and the
 * in-flight state renders as a status message instead of a disabled button.
 * This powers the signed-out purchase journey: `SubscribeActions` opens the
 * Clerk sign-in/sign-up modal first, and once the user is signed in it mounts
 * this button with `autoStart` so payment continues without another click.
 * If the request fails, the normal button + error UI is shown so the user can
 * retry.
 */
export default function SubscribeButton({
  planId,
  autoStart = false,
}: {
  planId: string
  /** Start the checkout request immediately on mount (see above). */
  autoStart?: boolean
}) {
  const [loading, setLoading] = useState(autoStart)
  const [error, setError] = useState<string | null>(null)
  const startedRef = useRef(false)

  async function handleSubscribe() {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch(`/api/plans/${planId}/checkout`, { method: 'POST' })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError((data as { error?: string }).error ?? 'Something went wrong. Please try again.')
        setLoading(false)
        return
      }

      const data = await res.json()
      window.location.href = (data as { checkoutUrl: string }).checkoutUrl
    } catch {
      setError('Something went wrong. Please try again.')
      setLoading(false)
    }
  }

  // autoStart fires the checkout request once, on mount — including after a
  // hard refresh that restored the pending-checkout intent.
  useEffect(() => {
    if (autoStart && !startedRef.current) {
      startedRef.current = true
      void handleSubscribe()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart])

  // While auto-starting, show a calm status instead of the button — the click
  // already happened (on the course page) or the session just completed.
  if (loading && autoStart) {
    return (
      <div
        role="status"
        className="flex items-center justify-center gap-3 py-2 text-m font-semibold text-[var(--color-text-primary)]"
      >
        <span
          aria-hidden
          className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-brand)] border-t-transparent"
        />
        Setting up your secure checkout…
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <Button
        onClick={handleSubscribe}
        disabled={loading}
        variant="primary"
        size="md"
      >
        {loading ? 'Redirecting to payment…' : 'Proceed to payment'}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-[var(--color-error-focus)] text-center">
          {error}
        </p>
      )}
    </div>
  )
}