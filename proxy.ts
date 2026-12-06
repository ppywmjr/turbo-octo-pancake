import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'

// Course detail pages (/courses/[id]) are public — every course is visible to
// everyone, and the detail page is the place to subscribe. Only the videos
// (which require enrollment) stay protected.
const isProtectedRoute = createRouteMatcher([
  /^\/videos/,
  /^\/courses\/[^/]+\/videos/,
])

export default clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) {
    await auth.protect()
  }
})

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}