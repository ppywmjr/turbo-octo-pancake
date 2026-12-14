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
 * primary fulfilment path, but it can lag or fail — so before showing the
 * confirmation we call the BFF sync route, which asks Stripe directly what
 * the user paid for and grants any missing subscription. That guarantees the
 * course is unlocked the moment the user is back on the site.
 */
function SuccessContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [status, setStatus] = useState<'syncing' | 'done' | 'failed'>('syncing')
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true

    const sessionId = searchParams.get('session_id')

    async function syncAndFinish() {
      try {
        const res = await fetch('/api/me/subscriptions/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sessionId ? { session_id: sessionId } : {}),
        })
        if (!res.ok) {
          setStatus('failed')
          return
        }
        setStatus('done')
        // Give the server-rendered page a moment to re-fetch the user's
        // courses, then send them home where "My Courses" shows the new course.
        router.refresh()
        setTimeout(() => router.push('/?checkout=success'), 800)
      } catch {
        setStatus('failed')
      }
    }

    void syncAndFinish()
  }, [router, searchParams])

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {status === 'syncing' && (
        <>
          <SectionHeading as="h2">Processing your payment…</SectionHeading>
          <BodyText muted>Just a moment while we unlock your course.</BodyText>
        </>
      )}
      {status === 'done' && (
        <>
          <SectionHeading as="h2">Payment received — thank you!</SectionHeading>
          <BodyText muted>Taking you back to your courses…</BodyText>
        </>
      )}
      {status === 'failed' && (
        <>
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
        </>
      )}
    </div>
  )
}

export default function CheckoutSuccessPage() {
  return (
    <CenterLayout>
      <Suspense
        fallback={
          <SectionHeading as="h2">Processing your payment…</SectionHeading>
        }
      >
        <SuccessContent />
      </Suspense>
    </CenterLayout>
  )
}