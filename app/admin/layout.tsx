import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'

import { isSuperAdmin } from '@/app/lib/admin'
import AdminNav from '@/app/components/organisms/admin/AdminNav'

/**
 * Gate and shell for the whole admin area.
 *
 * Permission check (UX layer — the backend /admin API enforces the same
 * super-admin flag independently via requireAdmin):
 *
 * 1. no Clerk session → back to the site (sign-in happens site-wide),
 * 2. signed in but `superAdmin` false (GET /me) → home with the standard
 *    unauthorized notice.
 *
 * Extensibility contract: every future admin entity (plans, emails, …) is a
 * new folder under app/admin/ inheriting this gate, plus an entry in
 * AdminNav — no new middleware or layout wiring.
 */
export const metadata = {
  title: 'Admin — Catherine Idalia Dance',
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { userId } = await auth()
  if (!userId) {
    redirect('/')
  }

  if (!(await isSuperAdmin())) {
    redirect('/?error=unauthorized')
  }

  return (
    <div className="flex flex-1 flex-col bg-[var(--color-surface)] min-h-screen">
      <AdminNav />
      <main className="w-full max-w-5xl mx-auto px-4 sm:px-8 py-8 flex flex-col gap-6 flex-1">
        {children}
      </main>
    </div>
  )
}