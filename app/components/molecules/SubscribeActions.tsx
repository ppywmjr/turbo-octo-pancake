'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth, useClerk } from '@clerk/nextjs'
import Button from '@/app/components/atoms/Button'
import ActivateCodeButton from '@/app/components/molecules/ActivateCodeButton'
import SubscribeButton from '@/app/components/molecules/SubscribeButton'

/**
 * The subscribe actions on the course detail page.
 *
 * - Signed in, purchasable plan (`canPurchase`): "Proceed to payment"
 *   (Stripe Checkout via the BFF) plus "Have a code?" (activation modal).
 * - Signed in, non-purchasable plan (activation-code-only or free): just
 *   "Have a code?".
 * - Signed out: the action prompts the user to sign in first (Clerk modal).
 *   Once the sign-in succeeds, the page is refreshed so the server re-renders
 *   with the signed-in actions.
 */
export default function SubscribeActions({
  planId,
  isSignedIn,
  canPurchase,
}: {
  /** The plan id chosen from the course's `plans[]` — never a course id. */
  planId: string
  isSignedIn: boolean
  /** Whether the chosen plan can be bought online (has a Stripe price). */
  canPurchase: boolean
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
        {canPurchase && <SubscribeButton planId={planId} />}
        <ActivateCodeButton />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <Button variant="secondary" size="md" onClick={() => clerk.openSignIn()}>
        Have a code?
      </Button>
    </div>
  )
}