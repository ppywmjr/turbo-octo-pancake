'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth, useClerk } from '@clerk/nextjs'
import Button from '@/app/components/atoms/Button'
import ActivateCodeButton from '@/app/components/molecules/ActivateCodeButton'
import SubscribeButton from '@/app/components/molecules/SubscribeButton'

/**
 * sessionStorage key holding the plan id of a purchase the user started while
 * signed out. The value is consumed (and removed) once the checkout is about
 * to run, so it never lingers to affect a later visit.
 */
const PENDING_CHECKOUT_KEY = 'pending-checkout-plan-id'

/**
 * The subscribe actions on the course detail page.
 *
 * - Signed in, purchasable plan (`canPurchase`): "Proceed to payment"
 *   (Stripe Checkout via the BFF) plus "Have a code?" (activation modal).
 * - Signed in, non-purchasable plan (activation-code-only or free): just
 *   "Have a code?".
 * - Signed out, purchasable plan: "Proceed to payment" opens the Clerk
 *   sign-up modal (the default — most visitors are new users; the modal still
 *   links to sign-in) and records a pending-checkout intent. As soon as the
 *   user is signed in, checkout starts automatically (`autoStart`) — no
 *   extra click. The intent survives a hard refresh via sessionStorage.
 * - Signed out, non-purchasable plan: "Have a code?" opens the same modal;
 *   once the sign-up succeeds, the page is refreshed so the server re-renders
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

  // A purchase started while signed out — restored from sessionStorage so a
  // hard refresh mid-journey still continues straight to payment.
  const [pendingCheckout, setPendingCheckout] = useState(() => {
    try {
      return sessionStorage.getItem(PENDING_CHECKOUT_KEY) === planId
    } catch {
      return false
    }
  })

  const signedIn = isSignedIn || Boolean(clientIsSignedIn)

  // The user just signed in via the modal. With a pending checkout, the
  // auto-start button below carries the journey on; otherwise refresh the
  // page so the server re-renders with the signed-in actions.
  useEffect(() => {
    if (!isSignedIn && clientIsSignedIn && !pendingCheckout) {
      router.refresh()
    }
  }, [isSignedIn, clientIsSignedIn, pendingCheckout, router])

  // The intent is one-shot: drop it as soon as the checkout is taking over.
  useEffect(() => {
    if (pendingCheckout && signedIn) {
      try {
        sessionStorage.removeItem(PENDING_CHECKOUT_KEY)
      } catch {
        // Ignore storage failures — checkout still proceeds
      }
    }
  }, [pendingCheckout, signedIn])

  /**
   * Signed-out purchase: remember the intent, then open the Clerk sign-up
   * modal — the app's default auth modal, since a purchase implies a new
   * account. The modal offers a "Sign in" link for returning users.
   */
  function startPurchaseJourney() {
    try {
      sessionStorage.setItem(PENDING_CHECKOUT_KEY, planId)
    } catch {
      // Ignore storage failures — the modal flow still works in-memory
    }
    setPendingCheckout(true)
    clerk.openSignUp()
  }

  // Signed in with a purchase waiting — start Stripe Checkout immediately.
  // Shows its own loading status while the request runs, then redirects.
  if (signedIn && pendingCheckout && canPurchase) {
    return <SubscribeButton planId={planId} autoStart />
  }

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
      {canPurchase && (
        <Button variant="primary" size="md" onClick={startPurchaseJourney}>
          Proceed to payment
        </Button>
      )}
      <Button variant="secondary" size="md" onClick={() => clerk.openSignUp()}>
        Have a code?
      </Button>
    </div>
  )
}