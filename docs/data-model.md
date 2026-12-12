# Data Model & Type System

This document provides a detailed overview of the core data models and type definitions used throughout the application. These types ensure type safety and consistency across the frontend, backend (BFF), and external service interactions.

## Core Entities

The application's data model is centered around three primary entities: `Plan`, `Course`, and `Video`.

> **Plans and courses are separate entities with independent ids** (never correlate them by value). A plan grants access to every course it is linked to (many-to-many); the API attaches the linked, active plans to each course as `plans[]` (`PlanSummary` below).

### 1. Plan
A `Plan` represents a subscription tier offered by the service. It defines access levels and pricing.

| Property | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | A unique identifier for the plan. |
| `name` | `string` | The display name of the subscription plan. |
| `description` | `string` | A brief description of what the plan includes. |
| `isFree` | `boolean` | Indicates if the plan is a free tier. |
| `billingInterval` | `'daily' \| 'weekly' \| 'monthly' \| 'yearly'` | The billing cycle of the plan. |
| `pricePence` | `number` | The price of the plan in pence (to avoid floating-point issues). |
| `isActive` | `boolean` | Indicates if the plan is currently available for subscription. |

**Example Usage:**
```typescript
import type { Plan } from '@/app/types/plan'

const myPlan: Plan = {
  id: 'plan-123',
  name: 'Premium Access',
  description: 'Full access to all courses.',
  isFree: false,
  billingInterval: 'monthly',
  pricePence: 1999,
  isActive: true,
}
```

### 2. Course
A `Course` is a collection of educational content (videos) organized under a specific topic. Subscription state is derived solely from `GET /me/courses` (the courses the signed-in user can access) — never by comparing course ids against plan ids.

| Property | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | A unique identifier for the course (independent of any plan id). |
| `title` | `string` | The title of the course. |
| `description` | `string \| null` | A detailed description of the course content. |
| `thumbnail` | `string \| null` | A URL to the course's thumbnail image. |
| `sortOrder` | `number` | The display order of the course. |
| `plans` | `PlanSummary[]` | The **active** plans linked to this course (`[]` when none) — the commercial info attached by `GET /courses` and `GET /courses/:id`. |

**PlanSummary** (in `app/types/course.ts`) — the slice of plan data a course needs to render its price line and offer checkout: `id`, `name`, `pricePence`, `billingInterval`, `isFree`, `isActive`. When a course has several plans, the one displayed/used for checkout is chosen by `pickCoursePlan` (`app/lib/plans.ts`): the cheapest plan with a set price, else a free plan, else the first unpriced ("Contact us") plan; `null` (no price, no subscribe actions) only when `plans` is empty (or nothing is active).

**Derived types** (in `app/types/course.ts`):

| Type | Description |
| :--- | :--- |
| `CourseProgress` | `{ watched, total }` — lesson counts for the progress bar on "My Courses" cards (computed by `fetchCourseProgress`). |
| `CourseWithProgress` | `{ course, progress }` — a course paired with its progress (or `null` when it couldn't be fetched), as passed to the home page. |

**Example Usage:**
```typescript
import type { Course } from '@/app/types/course'

const myCourse: Course = {
  id: 'course-abc',
  title: 'Mastering TypeScript',
  description: 'A deep dive into advanced TS features.',
  thumbnail: 'https://example.com/thumb.jpg',
  videos: [] // Populated with Video objects
}
```

### 3. Video
A `Video` represents an individual piece of content within a course.

| Property | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | A unique identifier for the video. |
| `title` | `string` | The title of the video. |
| `description` | `string` | A brief description of the video content. |
| `youtubeId` | `string` | The unique ID for the YouTube video. |
| `durationSeconds` | `number` | The length of the video in seconds. |

**Example Usage:**
```typescript
import type { Video } from '@/app/types/video'

const myVideo: Video = {
  id: 'vid-001',
  title: 'Introduction to Types',
  description: 'Learn the basics of TypeScript types.',
  youtubeId: 'dQw4w9WgXcQ',
  durationSeconds: 300,
}
```

---

## Type Relationships & Hierarchy

The data model links **Plans $\leftrightarrow$ Courses** (many-to-many) and nests **Course $\rightarrow$ Video**.

*   **Subscription Access**: A user is always subscribed to a `Plan`; a `Plan` grants access to every `Course` linked to it. The user's accessible courses come from `GET /me/courses`.
*   **Content Consumption**: A user accesses content through the `Course` structure, which contains multiple `Videos`.

### Type Safety Best Practices
*   **Always use explicit types**: Avoid using `any` at all costs. Use the defined types in `app/types/` for all function parameters, return values, and component props.
*   **Interface vs Type**: While both are used, prefer `type` for defining data structures and `interface` when you need to extend them.
*   **Centralized Definitions**: Keep all core entity types in their respective files within `app/types/` to maintain a single source of truth.
