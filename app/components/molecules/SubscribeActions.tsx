'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth, useClerk } from '@clerk/nextjs'
import Button from '@/app/components/atoms/Button'
import SubscribeButton from '@/app/components/molecules/SubscribeButton'
import ActivateCodeButton from '@/app/components/molecules/ActivateCodeButton'

/**
 * Toggle for the subscribe ("Proceed to payment") action. Set to `false` to
 * show only "Activate code".
 */
const SHOW_SUBSCRIBE_BUTTON = false

/**
 * The subscribe actions on the course detail page — "Proceed to payment" and
 * "Activate code".
 *
 * - Signed in: the real actions (Stripe checkout / activation modal).
 * - Signed out: both actions prompt the user to sign in first (Clerk modal).
 *   Once the sign-in succeeds, the page is refreshed so the server re-renders
 *   with the signed-in actions.
 */
export default function SubscribeActions({
  planId,
  isSignedIn,
}: {
  /** The plan id chosen from the course's `plans[]` — never a course id. */
  planId: string
  isSignedIn: boolean
}) {
  const router = useRouter()
  const clerk = useClerk()
  const { isSignedIn: clientIsSignedIn } = useAuth()

  // The user just signed in via the modal — re-render the page server-side
  useEffect(() => {
    if (!isSignedIn && clientIsSignedIn) {
      router.refresh()
    }
  }, [isSignedIn, clientIsSignedIn, router])

  if (isSignedIn) {
    return (
      <div className="flex flex-col gap-3">
        {SHOW_SUBSCRIBE_BUTTON && <SubscribeButton planId={planId} />}
        <ActivateCodeButton />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {SHOW_SUBSCRIBE_BUTTON && (
        <Button variant="primary" size="md" onClick={() => clerk.openSignIn()}>
          Proceed to payment
        </Button>
      )}
      <Button variant="secondary" size="md" onClick={() => clerk.openSignIn()}>
        Activate code
      </Button>
    </div>
  )
}