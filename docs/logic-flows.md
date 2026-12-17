# Core Logic & Data Flows

This document describes the most critical logic and data flows within the application, specifically focusing on how it interacts with external services and manages user state.

## 1. Authentication & User Sync Flow

The application uses **Clerk** for user authentication. To ensure the external subscription service is aware of authenticated users, a synchronization process is implemented.

### The Flow
1.  **User Authentication**: A user signs in via Clerk on the frontend.
2.  **Sync Trigger**: The `AuthSync` component (or a similar mechanism) triggers an authentication synchronization.
3.  **API Request**: A `POST` request is sent to `/api/auth/sync`.
4.  **BFF Processing**: 
    *   The `/api/auth/sync` route retrieves the user's identity and email from Clerk.
    *   It then makes a secure, server-side request to the external subscription service using `serverFetch`.
    *   The request includes the user's unique Clerk ID and email.
5.  **External Service Update**: The external service receives the user data, creates or updates a corresponding user record in its own database, and returns a response.
6.  **Completion**: The API route completes the request, ensuring the user is now "known" to the subscription system.

**Key Components Involved:**
*   `AuthSync.tsx`: The client-side component that initiates the sync.
*   `/api/auth/sync/route.ts`: The backend endpoint handling the synchronization logic.
*   `serverFetch.ts`: The utility used for secure, authenticated server-to-server communication.

---

## 2. Subscription & Checkout Flow

This is the primary conversion path for users to gain access to content. The **course detail page** (`/courses/[id]`) is the place to subscribe — it is public, so signed-out visitors can review any course before signing in.

### The Flow
1.  **Course Selection**: A user browses the course catalog on the home page (visible to everyone) and opens a course's detail page.
2.  **Initiate Checkout**: The user clicks "Proceed to payment" (`SubscribeButton`), which uses the **plan id** chosen from the course's `plans[]` (never the course id). Signed-out users are prompted to sign up first (Clerk sign-up modal, with a "Sign in" link for returning users); the purchase intent is stored in `sessionStorage`, and as soon as authentication completes the checkout starts automatically (the button mounts with `autoStart` and shows a "Setting up your secure checkout…" status) — no extra click needed. If the intent survives a hard refresh, the same auto-continue applies.
3.  **BFF Checkout Request**: 
    *   The client sends a `POST` request to `/api/plans/[planId]/checkout`.
    *   The API route validates the user's session via Clerk.
4.  **External Service Handshake**: 
    *   The API route requests a unique checkout URL from the external subscription service.
    *   This request is signed with an internal API key for security.
5.  **Redirection**: 
    *   The external service returns a unique, one-time-use checkout URL.
    *   The API route returns this URL to the client.
    *   The client-side code (e.g., in `SubscribeButton`) redirects the user to the external checkout page.
6.  **Completion**: Once the user completes the payment on the external site, they are redirected back to the application.

**Key Components Involved:**
*   `SubscribeActions.tsx`: The course detail page's subscribe actions (payment + activation code). For signed-out users the payment button records a pending-checkout intent (`sessionStorage`) and opens the Clerk sign-in/sign-up modal; checkout then auto-continues once signed in.
*   `SubscribeButton.tsx`: The UI element that triggers the checkout process. With `autoStart`, it begins the request on mount and shows a loading status while in flight.
*   `ActivateCodeButton.tsx` + `ActivationCodeModal.tsx`: The activation-code path (alternative to payment).
*   `/api/plans/[planId]/checkout/route.ts`: The API endpoint that orchestrates the checkout request.
*   `/api/me/subscriptions/route.ts`: The API endpoint that activates a course with a code.
*   `serverFetch.ts`: Used for secure communication with the external service.

### How a Stripe checkout is matched to a user (email is never the key)

When checkout is initiated, the external service creates the Stripe Checkout Session server-side and embeds the app user's identity in it — Stripe never has to "look the user up":

1.  **Stripe customer**: a Stripe Customer is created (if the user doesn't have one) and stored on their `User` row (`stripeCustomerId`); the session is created with this `customer` already attached.
2.  **`client_reference_id`**: set to the user's Clerk id — Stripe's official "who is this checkout for" field.
3.  **`metadata`**: `{ clerkUserId, planId }` travels with the session through the webhook, so fulfilment knows both the user and the plan.

Fulfilment (webhook `checkout.session.completed`, or the client-side sync fallback `POST /me/subscriptions/sync` if the webhook is missed) resolves the user purely from `metadata.clerkUserId` (falling back to `client_reference_id`), then creates the `Subscription` row keyed by user + plan. If the user row doesn't exist yet, a placeholder is created from the Clerk id — still no email involved.

**What if the buyer types a different email in Stripe Checkout?** Nothing breaks. The Stripe customer (and the metadata) were fixed when the session was created, so matching is unaffected; the email field only determines where the receipt is sent. The service never reads the customer email from the webhook to decide who to grant access to.

---

## 3. Course Detail Flow

The course detail page adapts to the user's enrollment state:

### The Flow
1.  **Course Lookup**: The page fetches the course by its **course id** server-side (`fetchCourse`, public `GET /courses/:id`) — the payload carries the course's commercial info in `plans[]` (active plans linked to the course), so no `GET /plans` is needed. Unknown ids redirect to the home page with `?error=course_not_found`. The plan shown for pricing/checkout is chosen from `plans[]` by `pickCoursePlan` (cheapest paid plan when several are linked; subscribe actions are hidden when `plans` is empty).
2.  **Enrollment Check**: If the user is signed in, the page fetches their courses (`fetchCourses`, `GET /me/courses`) and checks whether the course id matches an enrolled course — course ids are only ever compared against course ids.
3.  **Videos**:
    *   **Enrolled**: the full video list with per-video progress (`fetchCourseVideos`, authenticated) — rendered as a "Videos" grid of `VideoCard`s with Watched / In Progress badges, each linking to the video's player page.
    *   **Not enrolled** (signed out or in): the same video-card grid layout, but locked — from the public upstream endpoint `GET /courses/:id/videos` (`fetchCourseSyllabus`): padlock overlay, course thumbnail instead of the video thumbnail, and no links. Video titles are public, but the videos themselves require enrollment.
4.  **Subscribe Actions**: `SubscribeActions` renders "Have a code?" (or the Clerk sign-in prompt while signed out). Activation-code-only plans (no price, not free — `isActivationCodeOnlyPlan`) render an "Invite only" explanation instead of a price — the course can't be purchased right now.

**Key Components Involved:**
*   `app/courses/[id]/page.tsx`: The course detail page (server component).
*   `SubscribeActions.tsx` / `SubscribeButton.tsx` / `ActivateCodeButton.tsx`: The enrollment actions.
*   `VideoCard.tsx`: The video card (enrolled or locked).
*   `fetchCourseSyllabus` / `fetchCourseVideos` / `fetchCourseProgress` in `app/lib/courseVideos.ts`.

---

## Summary of Security Patterns

To maintain a secure environment, the application employs several key patterns:
*   **BFF Pattern**: All sensitive communication with the external service happens on the server side via API routes, preventing exposure of secrets to the client.
*   **Server-Side Authentication**: The application uses Clerk's server-side utilities (`auth()`, `currentUser()`) to verify user identity before performing any sensitive actions.
*   **Internal API Security**: The `serverFetch` utility automatically attaches a secure `x-internal-api-key` to all outgoing requests, ensuring only authorized requests from the application are accepted by the external service.
*   **Token-Based Authorization**: When communicating with the external service, the application often passes a user's JWT (JSON Web Token) to maintain identity context.
