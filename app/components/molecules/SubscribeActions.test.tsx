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

vi.mock('@/app/components/molecules/SubscribeButton', () => ({
  default: ({ planId }: { planId: string }) => (
    <div data-testid="subscribe-button" data-plan-id={planId} />
  ),
}))
vi.mock('@/app/components/molecules/ActivateCodeButton', () => ({
  default: () => <div data-testid="activate-code-button" />,
}))

import SubscribeActions from '@/app/components/molecules/SubscribeActions'

describe('SubscribeActions', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    mockAuthState.isSignedIn = false
  })

  describe('when signed in', () => {
    it('renders the SubscribeButton with the plan id and the ActivateCodeButton', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn />)

      const button = screen.getByTestId('subscribe-button')
      expect(button.getAttribute('data-plan-id')).toBe('plan-1')
      expect(screen.getByTestId('activate-code-button')).toBeTruthy()
    })

    it('does not render sign-in prompt buttons', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn />)

      expect(screen.queryByRole('button', { name: /proceed to payment/i })).toBeNull()
      expect(screen.queryByRole('button', { name: /activate code/i })).toBeNull()
    })
  })

  describe('when signed out', () => {
    it('renders "Proceed to payment" and "Activate code" prompts', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} />)

      expect(screen.getByRole('button', { name: /proceed to payment/i })).toBeTruthy()
      expect(screen.getByRole('button', { name: /activate code/i })).toBeTruthy()
    })

    it('does not render the real subscribe actions', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} />)

      expect(screen.queryByTestId('subscribe-button')).toBeNull()
      expect(screen.queryByTestId('activate-code-button')).toBeNull()
    })

    it('opens the Clerk sign-in modal when "Proceed to payment" is clicked', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} />)

      fireEvent.click(screen.getByRole('button', { name: /proceed to payment/i }))

      expect(mockOpenSignIn).toHaveBeenCalled()
    })

    it('opens the Clerk sign-in modal when "Activate code" is clicked', () => {
      render(<SubscribeActions planId="plan-1" isSignedIn={false} />)

      fireEvent.click(screen.getByRole('button', { name: /activate code/i }))

      expect(mockOpenSignIn).toHaveBeenCalled()
    })

    it('refreshes the page when the client auth state becomes signed in', async () => {
      const { rerender } = render(<SubscribeActions planId="plan-1" isSignedIn={false} />)

      // Simulate the user signing in via the Clerk modal
      mockAuthState.isSignedIn = true
      rerender(<SubscribeActions planId="plan-1" isSignedIn={false} />)

      await waitFor(() => {
        expect(mockRefresh).toHaveBeenCalled()
      })
    })
  })
})