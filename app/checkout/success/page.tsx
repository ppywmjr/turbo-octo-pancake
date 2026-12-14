'use client'

import { useEffect, useRef, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import CenterLayout from '@/app/components/templates/CenterLayout'
import { SectionHeading, BodyText } from '@/app/components/atoms/text'

/**
 * Stripe Checkout success landing page (`/checkout/success?session_id=...`).
 *
 * Stripe redirects here right after payment. The Stripe webhook is the
 * primary fulfilment path, but it can lag or fail — so we also call the BFF
 * sync route (which asks Stripe directly what the user paid for and grants
 * any missing subscription) to guarantee the course is unlocked the moment
 * the user is back on the site.
 *
 * UX: the payment is already confirmed at this point, so the thank-you is
 * shown IMMEDIATELY and the sync runs in the background — the user is never
 * made to wait on a "processing" screen for what is a sub-second operation.
 */
function SuccessContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [failed, setFailed] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true

    const sessionId = searchParams.get('session_id')

    async function syncInBackground() {
      try {
        const res = await fetch('/api/me/subscriptions/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sessionId ? { session_id: sessionId } : {}),
        })
        if (!res.ok) {
          setFailed(true)
          return
        }
        // Refresh server-rendered data, then send the user home where
        // "My Courses" now includes the new course.
        router.refresh()
        router.push('/?checkout=success')
      } catch {
        setFailed(true)
      }
    }

    void syncInBackground()
  }, [router, searchParams])

  if (failed) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <SectionHeading as="h2">We couldn&apos;t confirm your payment yet</SectionHeading>
        <BodyText muted>
          Your payment went through, but unlocking the course is taking longer than
          expected. It should appear shortly — if not, contact support.
        </BodyText>
        <Link
          href="/"
          className="text-sm font-semibold underline"
          style={{ color: 'var(--color-text)' }}
        >
          Go to my courses
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <SectionHeading as="h2">Payment received — thank you!</SectionHeading>
      <BodyText muted>Taking you back to your courses…</BodyText>
    </div>
  )
}

export default function CheckoutSuccessPage() {
  return (
    <CenterLayout>
      <Suspense
        fallback={
          <SectionHeading as="h2">Payment received — thank you!</SectionHeading>
        }
      >
        <SuccessContent />
      </Suspense>
    </CenterLayout>
  )
}