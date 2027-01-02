// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

import AdminEmailsPage from '@/app/admin/emails/page'

afterEach(() => {
  cleanup()
})

describe('app/admin/emails', () => {
  it('renders the Emails heading and the drip job trigger', () => {
    render(<AdminEmailsPage />)

    expect(screen.getByRole('heading', { name: 'Emails' })).toBeDefined()
    expect(
      screen.getByRole('button', { name: 'Trigger daily video emails job now' }),
    ).toBeDefined()
  })
})