// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('@clerk/nextjs', () => ({
  SignUpButton: ({
    children,
    forceRedirectUrl,
  }: {
    children: React.ReactNode
    forceRedirectUrl?: string
  }) => (
    <div data-testid="sign-up-button" data-redirect-url={forceRedirectUrl}>
      {children}
    </div>
  ),
  SignInButton: ({
    children,
    forceRedirectUrl,
  }: {
    children: React.ReactNode
    forceRedirectUrl?: string
  }) => (
    <div data-testid="sign-in-button" data-redirect-url={forceRedirectUrl}>
      {children}
    </div>
  ),
}))

import HeroCTA from '@/app/components/molecules/HeroCTA'

describe('HeroCTA', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders the sign-up button', () => {
    render(<HeroCTA />)

    expect(screen.getByText('Sign up now')).toBeTruthy()
  })

  it('renders the sign-in button', () => {
    render(<HeroCTA />)

    expect(screen.getByText('Sign in')).toBeTruthy()
  })

  it('sets the SignUpButton redirect URL to /', () => {
    render(<HeroCTA />)

    const wrapper = screen.getByTestId('sign-up-button')
    expect(wrapper.getAttribute('data-redirect-url')).toBe('/')
  })

  it('sets the SignInButton redirect URL to /', () => {
    render(<HeroCTA />)

    const wrapper = screen.getByTestId('sign-in-button')
    expect(wrapper.getAttribute('data-redirect-url')).toBe('/')
  })
})