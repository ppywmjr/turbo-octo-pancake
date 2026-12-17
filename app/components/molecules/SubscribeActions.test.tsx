// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const mockRefresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRefresh,
  }),
}))

const { mockAuthState, mockOpenSignUp } = vi.hoisted(() => ({
  mockAuthState: { isSignedIn: false },
  mockOpenSignUp: vi.fn(),
}))

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => mockAuthState,
  useClerk: () => ({ openSignUp: mockOpenSignUp }),
}))

vi.mock('@/app/components/molecules/ActivateCodeButton', () => ({
  default: () => <div data-testid="activate-code-button" />,
}))

vi.mock('@/app/components/molecules/SubscribeButton', () => ({
  default: ({ planId, autoStart }: { planId: string; autoStart?: boolean }) => (
    <div
      data-testid="subscribe-button"
      data-plan-id={planId}
      data-auto-start={autoStart ? 'true' : 'false'}
    />
  ),
}))

import SubscribeActions from '@/app/components/molecules/SubscribeActions'

describe('SubscribeActions', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    mockAuthState.isSignedIn = false
    sessionStorage.clear()
  })

  describe('when signed in', () => {
    it('renders ActivateCodeButton and the payment button for a purchasable plan', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn canPurchase />)

      expect(screen.getByTestId('activate-code-button')).toBeTruthy()
      expect(screen.getByTestId('subscribe-button')).toBeTruthy()
      expect(screen.getByTestId('subscribe-button').getAttribute('data-plan-id')).toBe('plan-1')
    })

    it('hides the payment button for a non-purchasable plan but keeps the code button', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn canPurchase={false} />)

      expect(screen.queryByTestId('subscribe-button')).toBeNull()
      expect(screen.getByTestId('activate-code-button')).toBeTruthy()
    })

    it('does not render sign-in prompt buttons', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn canPurchase />)

      expect(screen.queryByRole('button', { name: /proceed to payment/i })).toBeNull()
      expect(screen.queryByRole('button', { name: /have a code/i })).toBeNull()
    })
  })

  describe('when signed out', () => {
    it('renders both "Proceed to payment" and "Have a code?" for a purchasable plan', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase />)

      expect(screen.getByRole('button', { name: /proceed to payment/i })).toBeTruthy()
      expect(screen.getByRole('button', { name: /have a code/i })).toBeTruthy()
    })

    it('renders only "Have a code?" for a non-purchasable plan', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase={false} />)

      expect(screen.queryByRole('button', { name: /proceed to payment/i })).toBeNull()
      expect(screen.getByRole('button', { name: /have a code/i })).toBeTruthy()
    })

    it('does not render the real subscribe actions', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase={false} />)

      expect(screen.queryByTestId('activate-code-button')).toBeNull()
      expect(screen.queryByTestId('subscribe-button')).toBeNull()
    })

    it('opens the Clerk sign-up modal when "Have a code?" is clicked', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase />)

      fireEvent.click(screen.getByRole('button', { name: /have a code/i }))

      expect(mockOpenSignUp).toHaveBeenCalled()
    })

    it('records the pending-checkout intent and opens the sign-up modal when "Proceed to payment" is clicked', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase />)

      fireEvent.click(screen.getByRole('button', { name: /proceed to payment/i }))

      expect(mockOpenSignUp).toHaveBeenCalled()
      expect(sessionStorage.getItem('pending-checkout-plan-id')).toBe('plan-1')
    })

    it('starts checkout automatically once the user signs in after starting a purchase', async () => {
      const { rerender } = render(
        <SubscribeActions planId="plan-1" isSignedIn={false} canPurchase />,
      )

      // User clicks "Proceed to payment" — intent recorded, modal opens
      fireEvent.click(screen.getByRole('button', { name: /proceed to payment/i }))

      // Simulate the user completing sign-up via the Clerk modal
      mockAuthState.isSignedIn = true
      rerender(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase />)

      await waitFor(() => {
        const button = screen.getByTestId('subscribe-button')
        expect(button.getAttribute('data-auto-start')).toBe('true')
        expect(button.getAttribute('data-plan-id')).toBe('plan-1')
      })
      // The one-shot intent is consumed
      expect(sessionStorage.getItem('pending-checkout-plan-id')).toBeNull()
      // Checkout takes over the page — no plain refresh needed
      expect(mockRefresh).not.toHaveBeenCalled()
    })

    it('resumes an interrupted purchase after a hard refresh while signed in', () => {
      sessionStorage.setItem('pending-checkout-plan-id', 'plan-1')

      render(
        <SubscribeActions planId="plan-1" isSignedIn canPurchase />,
      )

      const button = screen.getByTestId('subscribe-button')
      expect(button.getAttribute('data-auto-start')).toBe('true')
      expect(sessionStorage.getItem('pending-checkout-plan-id')).toBeNull()
    })

    it('ignores a pending-checkout intent for a different plan', () => {
      sessionStorage.setItem('pending-checkout-plan-id', 'other-plan')

      render(<SubscribeActions planId="plan-1" isSignedIn canPurchase />)

      const button = screen.getByTestId('subscribe-button')
      expect(button.getAttribute('data-auto-start')).toBe('false')
      // The unrelated intent is left in place for its own plan
      expect(sessionStorage.getItem('pending-checkout-plan-id')).toBe('other-plan')
    })

    it('refreshes the page when the client auth state becomes signed in without a pending purchase', async () => {
      const { rerender } = render(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase />)

      // Simulate the user signing in via the Clerk modal
      mockAuthState.isSignedIn = true
      rerender(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase />)

      await waitFor(() => {
        expect(mockRefresh).toHaveBeenCalled()
      })
    })
  })
})