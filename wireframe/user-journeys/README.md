# User Journeys

Static HTML/CSS-only wireframes showing **end-to-end user journeys** through the Catherine Idalia Dance app.

Each file represents a complete flow — from first interaction through to the desired outcome — with screens connected by arrows and annotated with key decisions, states, API calls, and example backend responses.

## This iteration

These journeys reflect the next iteration of the app:

- **Every course is visible to everyone** — signed-out visitors can browse and
  sign up for any course. There is no "restricted" course concept.
- **The course detail page is the place to subscribe** — it shows the course,
  its price, its syllabus, and the subscribe actions ("Proceed to payment" and
  "Activate code").
- **The home page adapts to the user's state** — signed out (hero + catalog),
  signed in with no courses (catalog), and signed in with courses ("My Courses"
  + "More courses"). "My Courses" lives on the home page.

> Note: the API call blocks in each journey describe the **current**
> subscription-management backend. This iteration is a UX change first — whether
> the current APIs support these journeys (and what API changes are needed) is
> considered separately.

## View it

Open `index.html` in a browser to see the journey index. Or open any journey file directly.

## Structure

- `journeys.css` — styles shared by every journey page (page chrome, stages, screen mockups, API call blocks, mini UI components). Design tokens live in `../css/styles.css`.
- Each journey HTML file keeps only its page-specific styles in a small inline `<style>` block (e.g. the exact progress-bar width for that screen).

```bash
# Optional: serve from a local server
cd wireframe/user-journeys
python3 -m http.server 8081
# then open http://localhost:8081
```

## Journeys

The journeys are grouped by the user's state (matching the sections on the
[index page](index.html)).

### Signed in

| # | File | Journey |
|---|---|---|
| 1 | [`activate-a-course.html`](activate-a-course.html) | Sign in → browse courses → open course detail → activate with a code (incl. the 409 "already subscribed" error case) |
| 2 | [`subscribe-via-payment.html`](subscribe-via-payment.html) | Sign in → open course detail → Stripe checkout → redirected back → course active |
| 3 | [`browse-courses-and-watch-videos.html`](browse-courses-and-watch-videos.html) | "My Courses" on home → open course → view videos → watch on YouTube with progress tracking |
| 4 | [`error-invalid-activation-code.html`](error-invalid-activation-code.html) | Open course detail → enter wrong activation code → 400 → error shown → retry or cancel |
| 5 | [`resume-a-video.html`](resume-a-video.html) | Open a previously watched video → player loads at last position |
| 6 | [`error-service-unavailable.html`](error-service-unavailable.html) | Open course detail → activate → backend 503 → error shown → retry or cancel |

### Signed out

| # | File | Journey |
|---|---|---|
| 7 | [`first-time-visitor.html`](first-time-visitor.html) | Land on home (signed out) → hero + course catalog → sign up / sign in → redirected to signed-in home |
| 8 | [`browse-courses-signed-out.html`](browse-courses-signed-out.html) | Land on home (signed out) → browse the catalog → open a course's detail page — signed out the whole time |

### All users

| # | File | Journey |
|---|---|---|
| 9 | [`cookie-consent-flow.html`](cookie-consent-flow.html) | First visit → cookie modal → accept/decline → YouTube enabled or blocked |
| 10 | [`error-unauthorized-access.html`](error-unauthorized-access.html) | Try to access course/video without auth or enrollment → error → fix → retry |
| 11 | [`browse-policies.html`](browse-policies.html) | Footer links → cookie policy / terms of use → read → return |
