# Component & UI Architecture

This document provides an overview of the component structure and design patterns used in the application.

## Component Hierarchy & Organization

The application follows a modular component structure, primarily organized within the `app/components` directory using an atomic design system. Components are categorized based on their responsibility:

*   **`atoms/`**: The smallest building blocks — `Button`, `ButtonLink`, `Card`, `ButtonBack`, `BrandDivider`, `Table`, and the text primitives in `atoms/text/` (`PageHeading`, `SectionHeading`, `CardTitle`, `BodyText`, `PriceText`, `BillingInfo`, `PageLabel`, `StatusBadge`, `LinkText`).
*   **`molecules/`**: Combinations of atoms — `MediaCard`, `MediaCardSkeleton`, `ActivationCodeModal`, `ActivateCodeButton`, `SubscribeButton`, `SubscribeActions`, `CookieModal`, `ErrorNotification`.
*   **`organisms/`**: Larger feature components — `CourseCard` (enrolled course, with progress), `CourseCatalogCard` (catalog card with price), `FreePreviewCard` (wide 16:9 free-lesson feature on the signed-out home), `VideoCard` (enrolled or locked), `YoutubePlayer`.
*   **`templates/`**: Page-level layout structures — `CenterLayout`, `CardsSection`, `CardsGrid`, `HomeHero` (the signed-out home's cinematic video hero), `SiteHeader`, `Footer`.
*   **`utilities/`**: Non-visual helpers — `AuthSync`.

### Pages

*   **`app/page.tsx` + `app/HomeContent.tsx` + `app/home/`**: The adaptive home page. `HomeContent` (server) branches on auth state:
    *   **Signed out** (`HomeSignedOut`): a cinematic hero (`HomeHero` — muted looping performance video over a dark scrim, value proposition, a "Browse courses" CTA anchored to the catalog, and a small Clerk sign-in text link; no sign-up button — sign-up happens on course detail pages), then the free lesson as one wide `FreePreviewCard` (whole card is the link; free course preferred, else a paid course's teaser), then the full course catalog (id="courses") — every course is visible to everyone.
    *   **Signed in, no courses** (`HomeSignedIn`): a "Browse courses" grid.
    *   **Signed in, with courses** (`HomeSignedIn`): "My Courses" (enrolled courses with progress) plus "More courses" (not enrolled) — all cards link to the course detail page.
    *   `HomeSkeleton` is the Suspense fallback.
*   **`app/courses/[id]/page.tsx`**: The course detail page — **the place to subscribe and to reach the videos**. Its banner plays the course's free sample video (`teaserVideo`, when its URL is a playable YouTube link) in place of the static thumbnail, using the webapp's `YoutubePlayer` with `trackProgress=false`; otherwise it shows the thumbnail. It also shows the description, price, and the subscribe actions ("Have a code?"), plus a locked preview grid of `VideoCard`s (padlock, no links, course thumbnail) for non-enrolled users — the teaser is never listed there, since the banner plays it. Enrolled users instead see a "Videos" grid of `VideoCard`s with per-video progress badges. Activation-code-only plans (invite-only, no price) render an "Invite only" explanation instead of a price. At the bottom of the page, a "Find your next course" band (`CourseSuggestions`) lists payable courses the viewer doesn't own. The page is public (reachable while signed out); the subscribe actions prompt sign-in first.
*   **`app/courses/[id]/videos/`**: The course videos grid (kept for bookmarked URLs — the main flow reaches the same grid via the course detail page) and the video player page (subscription videos require enrollment; a paid course's teaser and a free course's videos play through the public endpoint). Below the player, every watch page has previous/next video buttons that walk the course's ordered video list (locked videos are skipped), and a "Find your next course" band (`CourseSuggestions`, fed by `fetchSuggestedCourses`) — only courses with a payable subscription plan (not activation-code-only), minus the current course and anything the viewer owns — using the same `CourseCatalogCard`s as the home page.
*   **`app/policies/`**: Static policy pages (terms of use, cookie policy).

## Key Journeys & Their Components

### Browsing & subscribing (course detail page)

1.  A visitor (signed out or in) browses the catalog on the home page; each `CourseCatalogCard` links to `/courses/[id]`.
2.  The course detail page fetches the course server-side via `fetchCourse` (`GET /courses/:id`, keyed by **course id**) and renders the price from the course's `plans[]` (`pickCoursePlan` + `formatPlanPrice`), and:
    *   **Not enrolled**: `SubscribeActions` — "Proceed to payment" (`SubscribeButton` → `POST /api/plans/[planId]/checkout`, using the chosen plan's id from `plans[]`) and "Have a code?" (`ActivateCodeButton` → `ActivationCodeModal` → `POST /api/me/subscriptions`, code-only — the back end resolves the plan). Both actions are hidden when the course has no active plans. While signed out, both actions open the Clerk sign-up modal first; "Proceed to payment" also stores a pending-checkout intent (`sessionStorage`) so that — once signed in — Stripe Checkout starts automatically with a loading status instead of requiring another click.
    *   **Enrolled**: a "Videos" grid of `VideoCard`s (linking to each video's player page) with Watched / In Progress badges.
    *   Activation-code-only plans (no price, not free — see `isActivationCodeOnlyPlan`) render an "Invite only" explanation instead of a price; no price is shown on catalog cards for them either.
3.  The locked video preview grid for non-enrolled users comes from the public upstream endpoint `GET /courses/:id/videos` (`fetchCourseSyllabus`) — video titles are public, watching requires enrollment.

### Course progress

`HomeContent` fetches per-course progress (`fetchCourseProgress`) for enrolled courses and passes it to `CourseCard`, which renders a progress bar and "X of Y lessons watched".

---

## Design Patterns & Principles

### 1. Separation of Concerns
The application maintains a clear separation between UI components and business logic.
*   **UI Components**: Focus on rendering and user interactions (e.g., `SubscribeButton`, `ActivateCodeButton`).
*   **Logic/Data Layer**: Complex operations, such as API calls to the external service, are handled by server-side helpers in `app/lib` (`plans.ts`, `courses.ts`, `courseVideos.ts`, `youtube.ts`) and the BFF routes in `app/api`.

### 2. Client vs. Server Components (Next.js)
The application makes strategic use of Next.js's component models:
*   **Server Components**: Used for data-heavy tasks such as fetching the course catalog, the user's courses, and videos from the backend (e.g., `HomeContent`, `HomeSignedIn`, the course detail page, `CourseCatalogCard`, `VideoCard`).
*   **Client Components**: Used for interactive elements that require browser-side state or effects (e.g., `AuthSync`, `SubscribeButton`, `ActivateCodeButton`, `SubscribeActions`, `ActivationCodeModal`). These are marked with the `'use client'` directive.

### 3. Responsive Design
The UI is built using **Tailwind CSS**, ensuring a responsive design. The layout adapts seamlessly to mobile, tablet, and desktop screens.

### 4. Error Handling & User Feedback
The application takes a proactive approach to error handling and user feedback.
*   **`ErrorNotification`**: Provides immediate, visual feedback for errors (e.g., unauthorized access) via the `?error=` query parameter.
*   **Graceful Degradation**: Skeleton components (`HomeSkeleton`, `MediaCardSkeleton`) provide visual feedback during loading states, improving perceived performance.

---

## Summary Table of Key Components

| Component | Type | Primary Responsibility |
| :--- | :--- | :--- |
| `HomeHero` | Client | The signed-out home's cinematic hero: video backdrop, "Browse courses" CTA and a Clerk sign-in text link. |
| `FreePreviewCard` | Server | Wide 16:9 free-lesson feature card; the whole card is the link to the free course or teaser watch page. |
| `SubscribeButton` | Client | Initiates the checkout process via the BFF API route. |
| `SubscribeActions` | Client | The course detail page's subscribe actions; prompts sign-in first when signed out. |
| `ActivateCodeButton` | Client | "Have a code?" button + modal; submits codes to the BFF. |
| `ActivationCodeModal` | Client | The activation code dialog (validation, error display). |
| `AuthSync` | Client | Synchronizes user identity with the subscription service. |
| `ErrorNotification` | Client | Displays error messages from the `?error=` query parameter. |
| `CourseCatalogCard` | Server | Catalog card (thumbnail, title, description, price) linking to the course detail page. |
| `CourseCard` | Server | Enrolled course card with progress, linking to the videos. |
| `VideoCard` | Server | An individual video card — enrolled (link, badges) or locked (padlock, course thumbnail, no link). |
| `ButtonLink` | Server | A `Link` styled like the `Button` atom. |
