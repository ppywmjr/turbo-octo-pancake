'use client'

import { SignUpButton, SignInButton } from '@clerk/nextjs'
import Button from '@/app/components/atoms/Button'

/**
 * The hero call-to-actions: Clerk sign-up / sign-in buttons, both redirecting
 * home after authentication.
 */
export default function HeroCTA() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <SignUpButton forceRedirectUrl="/">
        <Button variant="primary" size="md">
          Sign up now
        </Button>
      </SignUpButton>
      <SignInButton forceRedirectUrl="/">
        <Button variant="secondary" size="md">
          Sign in
        </Button>
      </SignInButton>
    </div>
  )
}