/**
 * Seed data for the local subscription-management mock server.
 *
 * Shapes mirror the real upstream service responses consumed by this app:
 *  - Plan   -> app/types/plan.ts
 *  - Course -> app/types/course.ts (with `plans[]` attached by the server)
 *  - Video  -> app/types/video.ts
 *
 * Plans and courses are SEPARATE entities with independent ids (UUID-ish here,
 * UUIDs on the real backend) — a course id never equals a plan id. The
 * plan↔course relationship is many-to-many and expressed via `planLinks`
 * below; a plan grants access to every course it is linked to. The server
 * attaches the linked (active) plans to each course as `plans[]`.
 *
 * The mock server deep-clones this on startup and mutates it in memory, so a
 * fresh `pnpm mock` always starts from this baseline.
 */

export interface Plan {
  id: string
  name: string
  description: string | null
  isFree: boolean
  billingInterval: 'daily' | 'weekly' | 'monthly' | 'yearly' | null
  pricePence: number | null
  isActive: boolean
  thumbnail: string | null
}

export interface Course {
  id: string
  title: string
  description: string | null
  thumbnail: string | null
  sortOrder: number
}

export interface Video {
  id: string
  title: string
  url: string
  thumbnail: string
  watched: boolean
  progressSecs: number
}

export const FLUTTER_PLAN_ID = 'c0a8a1b2-3d4e-4f5a-9b7c-1e2d3f4a5b60'
export const FREE_PLAN_ID = 'd1b9b2c3-4e5f-4a6b-8c7d-2f3e4a5b6c71'
export const FLUTTER_COURSE_ID = 'e2c0c3d4-5f6a-4b7c-9d8e-3a4f5b6c7d82'
export const FREE_COURSE_ID = 'f3d1d4e5-6a7b-4c8d-ae9f-4b5a6c7d8e93'

/**
 * Plans. The e2e journeys feature the course named exactly
 * "Flutters Online Training Programme" (via its plan), so we keep that name.
 */
export const plans: Plan[] = [
  {
    id: FLUTTER_PLAN_ID,
    name: 'Flutters Online Training Programme',
    description: 'Master Flutter development from scratch with hands-on projects.',
    isFree: false,
    billingInterval: 'monthly',
    pricePence: 1999,
    isActive: true,
    thumbnail: 'https://i.ytimg.com/vi/qnJ6LTcDHqs/hqdefault.jpg',
  },
  {
    id: FREE_PLAN_ID,
    name: 'Free Starter Plan',
    description: 'A free plan to explore the platform.',
    isFree: true,
    billingInterval: null,
    pricePence: null,
    isActive: true,
    thumbnail: 'https://i.ytimg.com/vi/Zb-nruUTCGo/hqdefault.jpg',
  },
]

/**
 * Courses. Each course's id is independent of any plan id; the commercial
 * side comes from the linked plans (see planLinks). Course thumbnails match
 * the real backend's e2e seed (reimagined-garbanzo/scripts/e2e/start-server.ts)
 * so the rendered catalog — and therefore the VRT baselines — is identical
 * against either backend.
 */
export const courses: Course[] = [
  {
    id: FLUTTER_COURSE_ID,
    title: 'Flutters Online Training Programme',
    description: 'Master Flutter development from scratch with hands-on projects.',
    thumbnail: 'https://i.ytimg.com/vi/irhT5ktBg-4/hqdefault.jpg',
    sortOrder: 0,
  },
  {
    id: FREE_COURSE_ID,
    title: 'Free Starter Plan',
    description: 'A free plan to explore the platform.',
    thumbnail: 'https://i.ytimg.com/vi/Zb-nruUTCGo/hqdefault.jpg',
    sortOrder: 1,
  },
]

/**
 * The many-to-many plan↔course links. A plan grants access to every course it
 * is linked to; GET /courses and GET /courses/:id attach the linked, active
 * plans to each course as `plans[]`, and /me/courses derives a session's
 * courses from its plan subscriptions through these links.
 */
export const planLinks: { planId: string; courseId: string }[] = [
  { planId: FLUTTER_PLAN_ID, courseId: FLUTTER_COURSE_ID },
  { planId: FREE_PLAN_ID, courseId: FREE_COURSE_ID },
]

/**
 * Videos grouped by COURSE id. A mix of watched / in-progress / untouched so
 * the status badges render meaningfully.
 */
export const videosByCourse: Record<string, Video[]> = {
  [FLUTTER_COURSE_ID]: [
    {
      id: 'vid-1',
      title: 'Flutter Basics — Getting Started',
      url: 'https://www.youtube.com/watch?v=bjgqwBQ8-7g',
      thumbnail: 'https://i.ytimg.com/vi/bjgqwBQ8-7g/hqdefault.jpg',
      watched: true,
      progressSecs: 0,
    },
    {
      id: 'vid-2',
      title: 'Flutter Basics — Widgets & Layouts',
      url: 'https://www.youtube.com/watch?v=DN22xptfnes',
      thumbnail: 'https://i.ytimg.com/vi/DN22xptfnes/hqdefault.jpg',
      watched: false,
      progressSecs: 81,
    },
    {
      id: 'vid-3',
      title: 'Flutter Basics — State Management',
      url: 'https://www.youtube.com/watch?v=BMkwmQmUa_g',
      thumbnail: 'https://i.ytimg.com/vi/BMkwmQmUa_g/hqdefault.jpg',
      watched: false,
      progressSecs: 0,
    },
  ],
}