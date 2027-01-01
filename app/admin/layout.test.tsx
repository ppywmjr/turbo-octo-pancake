// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

const { mockRedirect } = vi.hoisted(() => ({
  mockRedirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`)
  }),
}))
vi.mock('next/navigation', () => ({
  redirect: mockRedirect,
  usePathname: vi.fn(() => '/admin'),
}))

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}))

vi.mock('@/app/lib/admin', () => ({
  isSuperAdmin: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { isSuperAdmin } from '@/app/lib/admin'
import AdminLayout from '@/app/admin/layout'

async function renderLayout() {
  const element = await AdminLayout({ children: <div>Admin content</div> })
  return render(element)
}

describe('app/admin/layout (admin gate)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('redirects home when there is no Clerk session', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never)

    await expect(renderLayout()).rejects.toThrow('NEXT_REDIRECT:/')
    expect(mockRedirect).toHaveBeenCalledWith('/')
    // Never even asks about admin status for a signed-out visitor.
    expect(isSuperAdmin).not.toHaveBeenCalled()
  })

  it('redirects home with the unauthorized notice for a signed-in non-admin', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: 'user_123' } as never)
    vi.mocked(isSuperAdmin).mockResolvedValue(false)

    await expect(renderLayout()).rejects.toThrow('NEXT_REDIRECT:/?error=unauthorized')
    expect(mockRedirect).toHaveBeenCalledWith('/?error=unauthorized')
  })

  it('renders the admin shell for a super admin', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: 'user_123' } as never)
    vi.mocked(isSuperAdmin).mockResolvedValue(true)

    render(await AdminLayout({ children: <div>Admin content</div> }))

    expect(screen.getByText('Admin content')).toBeDefined()
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeDefined()
    expect(mockRedirect).not.toHaveBeenCalled()
  })
})