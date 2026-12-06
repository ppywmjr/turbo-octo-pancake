'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Button from '@/app/components/atoms/Button'
import ActivationCodeModal from '@/app/components/molecules/ActivationCodeModal'

/**
 * "Activate code" button + activation modal.
 *
 * Submits the code to the BFF route POST /api/me/subscriptions. On success the
 * page is refreshed so the server re-fetches the user's courses.
 */
export default function ActivateCodeButton() {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  // Force modal remount when showing an error (the modal hides propError once
  // the user has typed, so a fresh mount is needed to display it)
  const [errorRemountKey, setErrorRemountKey] = useState(0)

  async function handleActivate(code: string) {
    setError(null)
    setMessage(null)

    const res = await fetch('/api/me/subscriptions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ activationCode: code }),
    })

    // 409 = already subscribed — show message, keep the modal open
    if (res.status === 409) {
      setMessage('You already have a subscription to this plan. Try refreshing the page.')
      return
    }

    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      // The API returns the actual error in `detail` and a generic message in `error`
      const message =
        data.detail || data.error === 'Invalid activation code'
          ? 'The activation code you entered is incorrect. Please check and try again.'
          : 'Something went wrong, please try again later.'
      setError(message)
      setErrorRemountKey((k) => k + 1)
      return
    }

    // Successful activation — refresh the page to show the new course
    setIsOpen(false)
    router.refresh()
  }

  return (
    <>
      <Button variant="secondary" size="md" onClick={() => setIsOpen(true)}>
        Activate code
      </Button>
      {message && (
        <p role="status" className="text-center text-sm font-semibold text-[var(--color-success)]">
          {message}
        </p>
      )}
      <ActivationCodeModal
        key={errorRemountKey}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSubmit={handleActivate}
        error={error}
      />
    </>
  )
}
