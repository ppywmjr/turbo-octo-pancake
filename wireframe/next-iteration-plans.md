# Next Iteration — 3 UX Plans (Rough Outlines)

**Goal for this iteration**

- People who are **not signed in** can see courses that are **open to anyone to sign up**, but **cannot see** courses that are not open to anyone.
- People who **have signed up to a course** can still see other courses they could potentially sign up to — i.e. there is a place to see **both** their enrolled courses **and** the courses they could still enroll in.

These are three different rough outlines, focused on the user experience: what pages exist, and what the user sees on each page in each state. They deliberately do **not** worry about whether the current APIs support these journeys — API changes can be considered later.

---

## Shared assumptions (apply to all three plans)

**Two kinds of courses**

- **Open** — open to anyone to sign up. Visible to everyone (signed out and signed in). Enrolled via payment (or free).
- **Restricted** — not open to anyone (e.g. activation-code / invite-only). Visible **only** to signed-in users. Enrolled via activation code.

**Three user states**

1. **Signed out**
2. **Signed in, no courses**
3. **Signed in, with courses** (enrolled in one or more)

**Unchanged from today**

Clerk sign-in / sign-up, the video player + progress tracking, cookie consent, the policy pages, the activation-code modal, and the (Stripe) payment checkout.

**Open question that affects all plans**

Should **restricted** courses be visible to *all* signed-in users (they just can't enroll without a code), or only to users who actually hold a code? The plans below assume: **visible to all signed-in users**.

---

## Plan A — "One adaptive home" (minimal change)

Keep the current single-home structure. The home page adapts to the user's state, and the "More Courses" section that is currently an empty "Coming soon..." placeholder is actually populated. No new pages are added (the subscribe page already exists).

### Pages

| Page | URL |
| --- | --- |
| Home (3 states) | `/` |
| Course videos | `/courses/[id]/videos` |
| Video player | `/courses/[id]/videos/[videoId]` |
| Subscribe (payment) | `/subscribe/[planId]` |
| Policies | `/terms`, `/cookie-policy` |

### Home — signed out

- Hero (brand name, tagline) — as today.
- **New:** an "Open courses" grid below the hero — **open courses only**. Each card: thumbnail, title, short description, price, and a **"Sign up"** button.
- Clicking "Sign up" → Clerk sign-in / sign-up → redirect back → the user lands on the signed-in home with that course ready to pay for (or taken straight to the subscribe page).
- **Restricted courses: not shown at all.**
- If there are no open courses: hero only (today's behaviour).

### Home — signed in, no courses

- "Browse courses" heading (replaces today's "Sign up").
- **One grid containing all courses** (open + restricted):
  - Open course card → price + **"Sign up"** button (→ payment).
  - Restricted course card → **"Activate code"** button (→ modal), as today.
- No "My Courses" section (nothing enrolled yet).

### Home — signed in, with courses

- **"My Courses"** section: enrolled course cards with progress (e.g. "3 of 12 lessons watched") and a "Continue" / "View videos" link.
- **"More courses"** section: every course the user has **not** enrolled in yet (open + restricted), with the same card CTAs as above. This replaces the "Coming soon..." placeholder.

### Course videos / player / subscribe

Unchanged from today.

### Pros / cons

- ✅ Smallest change; reuses the existing pages and components.
- ✅ Everything is on one page — no navigation to learn.
- ❌ The home page gets long and crowded as the catalog grows.
- ❌ No place for course detail (syllabus, instructor, longer description) — cards go straight to the videos.
- ❌ Discovery is limited to the home page; there is no persistent nav.
- ❌ Signed-out users see a different page shape (hero) than signed-in users (grid), which can feel jarring right after signing in.

---

## Plan B — "Catalog + My Courses" (persistent nav, two main pages)

Split discovery and "my stuff" into two dedicated pages behind a persistent header nav. The home page becomes a landing page.

### Pages

| Page | URL |
| --- | --- |
| Home (landing) | `/` |
| Course catalog | `/courses` |
| My Courses | `/my-courses` |
| Course videos | `/courses/[id]/videos` |
| Video player | `/courses/[id]/videos/[videoId]` |
| Subscribe (payment) | `/subscribe/[planId]` |
| Policies | `/terms`, `/cookie-policy` |

### Header (new, always visible)

- Brand name (left).
- Nav: **"Courses"** (everyone) and **"My Courses"** (signed in only).
- Right: "Sign in" / "Sign up" (signed out) or the user avatar (signed in).

### Home — signed out

- Hero, as today.
- **New:** "Featured courses" — up to 3 **open** courses, cards with a "Sign up" CTA.
- A "Browse all courses" CTA → `/courses`.
- **Restricted courses: not shown.**

### Home — signed in (with or without courses)

- Smaller hero, or a "Welcome back".
- If enrolled: a **"Continue where you left off"** strip — enrolled courses with progress and a "Continue" button.
- "Featured courses" — open courses the user has not enrolled in.
- "Browse all courses" CTA.

### Course catalog (`/courses`)

- **Signed out:** open courses only. Cards: thumbnail, title, description, price, "Sign up" button.
- **Signed in:** all courses (open + restricted), each card in one of three states:
  - **Enrolled** → "Enrolled ✓" badge, progress, "Continue" button.
  - **Open, not enrolled** → price + "Sign up" button.
  - **Restricted** → "Activate code" button.
- Optional: split into "Open courses" / "Code-only courses" sections, or one mixed grid with badges.

### My Courses (`/my-courses`)

- **Signed out:** redirect to home (or a sign-in prompt).
- **Signed in, no courses:** empty state — "You haven't enrolled in any courses yet" + a "Browse courses" CTA.
- **Signed in, with courses:** enrolled course cards with a progress bar, "Continue watching" (links to the next unwatched video), and "View all videos".

### Course videos / player / subscribe

Unchanged from today.

### Pros / cons

- ✅ Clear, scalable information architecture; persistent nav means the user always knows where to go.
- ✅ The catalog can grow without crowding the home page.
- ✅ "My Courses" gives enrolled users a dedicated home base.
- ❌ More pages to build; the home page is less content-rich (more of a marketing page).
- ❌ One extra click to reach a course from the home page.
- ❌ Bigger change to the app shell (header / nav).

---

## Plan C — "Course detail hub" (detail-page-driven)

Every course gets a **detail page** that becomes the central experience: it presents the course, handles enrollment (payment or code), and links into the videos. Home and "My Courses" become lightweight.

### Pages

| Page | URL |
| --- | --- |
| Home (landing) | `/` |
| Course detail (the hub) | `/courses/[id]` |
| My Courses | `/my-courses` |
| Course videos | `/courses/[id]/videos` |
| Video player | `/courses/[id]/videos/[videoId]` |
| Subscribe (payment) | `/subscribe/[planId]` (or folded into the detail page) |
| Policies | `/terms`, `/cookie-policy` |

### Header

Same as Plan B (Courses, My Courses, Sign in / avatar).

### Home — signed out

- Hero + a few featured **open** courses (cards link to their detail pages).
- "Browse all courses" → `/courses` (a simple list of open courses).
- **Restricted courses: not shown anywhere.**

### Home — signed in

- "Continue where you left off" (if enrolled) + featured courses.

### Course detail (`/courses/[id]`) — the hub, varies by state

- **Signed out + open course**
  - Title, long description, instructor, hero image / thumbnail.
  - Syllabus: the list of video titles (locked — no thumbnails, or blurred).
  - Price + **"Sign up"** button → Clerk sign-in → payment → back on this page, now enrolled.
- **Signed out + restricted course**
  - **Not found (404)** — the course is invisible to signed-out users.
- **Signed in + open, not enrolled**
  - Same as above; "Sign up" goes straight to payment.
- **Signed in + restricted, not enrolled**
  - Details + locked syllabus + an **"Activate code"** form (inline or modal).
- **Signed in + enrolled**
  - Details + full syllabus with per-video progress (Watched / In Progress badges) + a **"Continue"** button (jumps to the next unwatched video) + "View all videos".

### My Courses (`/my-courses`)

- A simple list of enrolled courses: thumbnail, title, progress bar, "Continue" / "View course".
- An empty state for users with no courses.

### Pros / cons

- ✅ Rich course presentation — room for marketing, syllabus, and instructor.
- ✅ One place for the enrollment decision, for both payment and code.
- ✅ A natural place to add previews, testimonials, etc. later.
- ❌ The biggest change; introduces a new page type.
- ❌ One more click between the catalog and the videos.
- ❌ More to build and maintain (a detail page with five state variants).

---

## Comparison

| | **A: Adaptive home** | **B: Catalog + My Courses** | **C: Detail hub** |
| --- | --- | --- | --- |
| New pages | 0 (subscribe exists) | 2 (`/courses`, `/my-courses`) | 3 (`/courses/[id]`, `/courses` list, `/my-courses`) |
| Persistent nav | No | Yes | Yes |
| Course detail page | No | No | Yes |
| Signed-out discovery | Home grid | Home featured + `/courses` | Home featured + `/courses` |
| Enrolled vs. available | Sections on home | Separate pages | My Courses + detail page |
| Change size | Small | Medium | Large |
| Scales with catalog | Poorly | Well | Well |
| Rich course presentation | No | No | Yes |

## What to decide

1. Where should discovery live — on the home page (A) or on a dedicated catalog (B / C)?
2. Do we want a course detail page (C), or go straight from card to videos (A / B)?
3. Should restricted (code-only) courses be visible to **all** signed-in users, or only to those who hold a code?
4. Should "My Courses" be a section on the home page (A) or its own page (B / C)?
