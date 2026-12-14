import type { Metadata } from 'next'
import { ClerkProvider } from '@clerk/nextjs'
import SiteHeader from '@/app/components/templates/SiteHeader'
import Footer from '@/app/components/templates/Footer'
import { Geist, Geist_Mono, Inter_Tight, Oranienbaum } from 'next/font/google'
import AuthSync from '@/app/components/utilities/AuthSync'
import CookieModal from '@/app/components/molecules/CookieModal'
import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

// Fonts used by the main WordPress site (catherineidalia.co.uk) — the header
// and nav mirror that brand typography.
const interTight = Inter_Tight({
  variable: '--font-inter-tight',
  subsets: ['latin'],
  weight: ['400', '600'],
})

const oranienbaum = Oranienbaum({
  variable: '--font-oranienbaum',
  subsets: ['latin'],
  weight: '400',
})

export const metadata: Metadata = {
  title: 'Catherine Idalia Dance',
  description: 'Dance course',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} ${interTight.variable} ${oranienbaum.variable} antialiased flex flex-col min-h-screen`}>
        <ClerkProvider>
          <AuthSync />
          <SiteHeader />
          <main className="flex flex-1 flex-col">
            {children}
          </main>
          <CookieModal />
          <Footer />
        </ClerkProvider>
      </body>
    </html>
  )
}