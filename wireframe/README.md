# Catherine Idalia Dance — Wireframe

A static **HTML/CSS-only** wireframe of the Next.js app in `../app`. There is no
build step, no framework, and no JavaScript. All data that would normally come
from the backend (courses, videos, cookie tables) is **hardcoded** in the HTML
so every screen can be viewed by simply opening a file in a browser.

The goal is to make it trivial to **compare different ideas for how the site
could look in the future** — see [Trying a new look](#trying-a-new-look).

## This iteration

This wireframe reflects the next iteration of the app:

- **Every course is visible to everyone** — signed-out visitors can browse and
  sign up for any course. There is no "restricted" course concept.
- **The course detail page is the place to subscribe** — it shows the course,
  its price, its syllabus, and the subscribe actions ("Proceed to payment" and
  "Have a code?").
- **The home page adapts to the user's state** — signed out (hero + catalog),
  signed in with no courses (catalog), and signed in with courses ("My Courses"
  + "More courses"). "My Courses" lives on the home page.

## View it

Open any file directly in a browser, e.g. `index.html`. No server needed.

If you prefer a local server (optional):

```bash
cd wireframe
python3 -m http.server 8080
# then open http://localhost:8080
```

## Pages

| File | Screen (matches the real app) |
| --- | --- |
| [`index.html`](index.html) | Home, **signed out** — compact hero (name, tagline, Sign up / Sign in) **plus the full course catalog**. Every course is visible; each card links to the course detail page. |
| [`home-signed-in.html`](home-signed-in.html) | Home, **signed in, no courses** — "Browse courses" grid. Each card links to the course detail page. |
| [`home-courses.html`](home-courses.html) | Home, **signed in, with courses** — "My Courses" (enrolled, with progress, → videos) + "More courses" (not enrolled, → course detail). |
| [`course-detail.html`](course-detail.html) | **Course detail — the place to subscribe.** Course banner, description, price, "Proceed to payment" + "Have a code?" (opens the activation modal), and a locked syllabus. Shows the not-enrolled state. |
| [`course-videos.html`](course-videos.html) | Course videos — grid of video cards with **Watched** / **In Progress** badges. |
| [`video-player.html`](video-player.html) | Video player page — stand-in for the YouTube player (cookie-consented state) with a progress bar. |
| [`terms-of-use.html`](terms-of-use.html) | Terms of use policy page. |
| [`cookie-policy.html`](cookie-policy.html) | Cookie & storage policy page with data tables. |

The pages are cross-linked (hero → signed-in home, course card → course detail
→ videos → player, footer → policies) so you can click through the main flow.

## Home page switcher

The three home pages (signed out, signed in, with courses) are linked together
by a **floating switch** at the bottom of the screen — a pill-shaped nav with
three links ("Signed out" / "Signed in" / "With courses"). The active version
is highlighted in the brand color. It's a pure anchor-link nav with no
JavaScript, so each page just points at its own three targets and marks the
current one as `.is-active`. The course detail page is a separate page and does
not use the switcher.

## Draft: cinematic hero concept (`hero-draft/`)

A draft iteration exploring a stronger home-page proposition per visitor
state, leaving the course sections unchanged:

| File | Screen |
| --- | --- |
| [`hero-draft/index.html`](hero-draft/index.html) | Home, **signed out** — full-width cinematic hero (performance video/photo backdrop like the WordPress homepage) with a benefit-driven value proposition; "Sign in" demoted to a text link. Below it, the single free video as a wide feature band instead of a lone card, then the unchanged catalog. |
| [`hero-draft/home-signed-in.html`](hero-draft/home-signed-in.html) | Home, **signed in, no courses** — no marketing hero; a slim greeting band with a "Watch the free lesson" hook, then the unchanged "Browse courses" grid. |
| [`hero-draft/home-courses.html`](hero-draft/home-courses.html) | Home, **signed in, with courses** — slim "Welcome back" band plus an optional "Continue watching" card; "My Courses" / "More courses" unchanged. |
| [`hero-draft/alt-split.html`](hero-draft/alt-split.html) | Home, **signed out — alternative "editorial split"** — value proposition and the free taster video share one horizontal section (copy left, taster as the hero visual right); warm cream surface, serif headline, gold accent panel, no background video. Styles in [`hero-draft/css/split.css`](hero-draft/css/split.css). |

Its only extra styles live in [`hero-draft/css/hero.css`](hero-draft/css/hero.css)
(loaded after `css/styles.css`), so nothing in the current wireframe changes.
If the concept lands, the pieces to port into the app are the cinematic hero
(reusing the WordPress YouTube embed) in `HomeSignedOut`, and the greeting /
continue-watching bands in `HomeSignedIn`.

## Files

```
wireframe/
  hero-draft/
    index.html            # draft home screens (see above)
    home-signed-in.html
    home-courses.html
    css/hero.css
  index.html
  home-signed-in.html
  home-courses.html
  course-detail.html
  course-videos.html
  video-player.html
  terms-of-use.html
  cookie-policy.html
  css/
    styles.css          # the whole design system (tokens + components)
    themes/
      alt-elegant.css   # example alternative look (see below)
  README.md
```

## Trying a new look

Every visual decision lives in the `:root` token block at the top of
[`css/styles.css`](css/styles.css) — brand color, text colors, surfaces, font,
corner radius, shadows, and spacing. Components reference only those tokens, so
to explore a new direction you change **one block** and every page updates.

To compare a specific alternative, add a second stylesheet that overrides the
tokens, after the main one:

```html
<link rel="stylesheet" href="css/styles.css" />
<link rel="stylesheet" href="css/themes/alt-elegant.css" />
```

[`css/themes/alt-elegant.css`](css/themes/alt-elegant.css) is a worked example:
a calmer, more editorial palette with a serif display face and squared corners.
Copy it as a starting point for your own ideas — you only need to override the
tokens (and optionally a few component rules).

### Tokens worth experimenting with

- `--color-brand` / `--color-brand-hover` / `--color-on-brand` — primary accent & buttons
- `--color-text-primary` / `--color-text-muted` — heading & body text
- `--color-surface` / `--color-surface-text` — page & card backgrounds
- `--font-sans` — base typeface
- `--radius-card` / `--radius-control` — how round cards and buttons are
- `--shadow-card` / `--shadow-card-hover` — card elevation
- `--space-page-x` / `--space-page-y` / `--content-max` — layout density & width

## Site menu header

Every page carries the **site menu header** (`.site-menu` in
[`css/styles.css`](css/styles.css)), mirroring the main WordPress site and the
app's `SiteHeader`: logo left, uppercase accent-coloured links right on
desktop, centred logo with a hamburger-revealed menu on mobile (hidden
checkbox toggle — still no JavaScript). Menu items link to
`catherineidalia.co.uk`; the logo links to the app home. Signed-in pages show
the avatar circle standing in for the Clerk user button; the signed-out home
does not.

## Notes on fidelity

- **Thumbnails** are CSS gradient placeholders (`.poster--1` … `.poster--6`)
  standing in for real images, so the wireframe works offline. Swap in real
  images by replacing a `.poster` div with an `<img>`.
- **The activation modal** uses a hidden checkbox + CSS `:checked` so it opens
  and closes with no JavaScript. It now lives on the course detail page.
- **The video player** is a static stand-in (screen + progress bar), not a real
  YouTube embed.
- **Course progress** on "My Courses" uses a simple `.progress` bar (a fixed
  width stands in for the real percentage).
- Content (course titles, video titles, prices) is representative dance-themed
  data, not the mock server's placeholder data.
