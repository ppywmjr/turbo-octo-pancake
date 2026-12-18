import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'

// Course pages are public — every course is visible to everyone, and the
// detail page is the place to subscribe. Course videos are no longer walled
// here either: the watch page serves free-course and teaser videos to logged-out
// visitors and redirects everyone else to the course page (or the unauthorized
// error), and the video list page redirects signed-out visitors to the course
// detail page. Centralising that logic in the pages avoids a sign-in wall in
// front of the free-preview funnel.
const isProtectedRoute = createRouteMatcher([
  /^\/videos/,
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