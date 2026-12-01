# Catherine Idalia Dance — Wireframe

A static **HTML/CSS-only** wireframe of the Next.js app in `../app`. There is no
build step, no framework, and no JavaScript. All data that would normally come
from the backend (plans, courses, videos, cookie tables) is **hardcoded** in the
HTML so every screen can be viewed by simply opening a file in a browser.

The goal is to make it trivial to **compare different ideas for how the site
could look in the future** — see [Trying a new look](#trying-a-new-look).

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
| [`index.html`](index.html) | Home, **signed out** — hero with name, tagline, Sign up / Sign in. (Header is hidden here, as in the app.) |
| [`home-signed-in.html`](home-signed-in.html) | Home, **signed in, no courses** — "Sign up" grid of plan cards. Each "Activate code" button opens the activation modal (pure CSS, no JS). |
| [`home-courses.html`](home-courses.html) | Home, **signed in, with courses** — "My Courses" grid + "More Courses / Coming soon". |
| [`subscribe.html`](subscribe.html) | Subscribe page — plan detail card with price and "Proceed to payment". |
| [`course-videos.html`](course-videos.html) | Course videos — grid of video cards with **Watched** / **In Progress** badges. |
| [`video-player.html`](video-player.html) | Video player page — stand-in for the YouTube player (cookie-consented state) with a progress bar. |
| [`terms-of-use.html`](terms-of-use.html) | Terms of use policy page. |
| [`cookie-policy.html`](cookie-policy.html) | Cookie & storage policy page with data tables. |

The pages are cross-linked (hero → signed-in home, course card → videos →
player, footer → policies) so you can click through the main flow.

## Home page switcher

The three home pages (signed out, signed in, with courses) are linked together
by a **floating switch** at the bottom of the screen — a pill-shaped nav with
three links ("Signed out" / "Signed in" / "With courses"). The active version
is highlighted in the brand color. It's a pure anchor-link nav with no
JavaScript, so each page just points at its own three targets and marks the
current one as `.is-active`.

## Files

```
wireframe/
  index.html
  home-signed-in.html
  home-courses.html
  subscribe.html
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

## Notes on fidelity

- **Thumbnails** are CSS gradient placeholders (`.poster--1` … `.poster--6`)
  standing in for real images, so the wireframe works offline. Swap in real
  images by replacing a `.poster` div with an `<img>`.
- **The activation modal** uses a hidden checkbox + CSS `:checked` so it opens
  and closes with no JavaScript.
- **The video player** is a static stand-in (screen + progress bar), not a real
  YouTube embed.
- Content (plan names, course titles, video titles, prices) is representative
  dance-themed data, not the mock server's placeholder data.
