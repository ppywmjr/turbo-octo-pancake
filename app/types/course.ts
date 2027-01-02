import type { BillingInterval } from '@/app/types/plan'

/**
 * The commercial info attached to a course by the subscription-management
 * back end: the *active* plans linked to this course (a plan grants access to
 * every course it is linked to). Empty when no active plan grants the course.
 *
 * A PlanSummary is NOT a Plan — it is the slice of plan data a course needs to
 * render its price line and offer checkout. Plan ids are independent of course
 * ids; never correlate the two by value.
 */
export interface PlanSummary {
  id: string
  name: string
  pricePence: number | null
  billingInterval: BillingInterval | null
  isFree: boolean
  isActive: boolean
}

/**
 * A course's free sample video — watchable without a subscription even on
 * otherwise paid courses. Shaped like a Video but without progress fields.
 */
export interface TeaserVideo {
  id: string
  title: string
  url: string
  thumbnail: string
}

export interface Course {
  id: string
  title: string
  description: string | null
  thumbnail: string | null
  sortOrder: number
  /** True when the whole course is watchable without a subscription. */
  isFree: boolean
  /** True when the course is hidden from every catalogue list and reachable
   *  only via its direct link (unlisted-courses PLAN). Optional: older API
   *  responses and mock fixtures may omit it. */
  isUnlisted?: boolean
  /** The course's free sample video, or null when none is set. */
  teaserVideo: TeaserVideo | null
  /** Active plans linked to this course ([] when none). */
  plans: PlanSummary[]
}

export interface CoursesResponse {
  courses: Course[]
  hasMore: boolean
  total: number
  offset: number
  limit: number
}

export interface CourseProgress {
  watched: number
  total: number
}

export interface CourseWithProgress {
  course: Course
  progress: CourseProgress | null
}