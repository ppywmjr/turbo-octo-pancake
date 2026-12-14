// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const mockRefresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRefresh,
  }),
}))

const { mockAuthState, mockOpenSignIn } = vi.hoisted(() => ({
  mockAuthState: { isSignedIn: false },
  mockOpenSignIn: vi.fn(),
}))

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => mockAuthState,
  useClerk: () => ({ openSignIn: mockOpenSignIn }),
}))

vi.mock('@/app/components/molecules/ActivateCodeButton', () => ({
  default: () => <div data-testid="activate-code-button" />,
}))

vi.mock('@/app/components/molecules/SubscribeButton', () => ({
  default: ({ planId }: { planId: string }) => (
    <div data-testid="subscribe-button" data-plan-id={planId} />
  ),
}))

import SubscribeActions from '@/app/components/molecules/SubscribeActions'

describe('SubscribeActions', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    mockAuthState.isSignedIn = false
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
    it('renders "Have a code?" and no payment actions while signed out', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase />)

      expect(screen.queryByRole('button', { name: /proceed to payment/i })).toBeNull()
      expect(screen.getByRole('button', { name: /have a code/i })).toBeTruthy()
    })

    it('does not render the real subscribe actions', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase={false} />)

      expect(screen.queryByTestId('activate-code-button')).toBeNull()
    })

    it('opens the Clerk sign-in modal when "Have a code?" is clicked', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} canPurchase />)

      fireEvent.click(screen.getByRole('button', { name: /have a code/i }))

      expect(mockOpenSignIn).toHaveBeenCalled()
    })

    it('refreshes the page when the client auth state becomes signed in', async () => {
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
