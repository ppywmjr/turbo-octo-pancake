/**
 * Admin-area data shapes — the slices of the backend /admin API the admin
 * pages render. Kept separate from the public Course/Video types because the
 * admin views carry management-only fields (positions, publication state,
 * course membership counts).
 */

/** A course row in the admin catalogue — public fields plus management data. */
export interface AdminCourse {
  id: string
  title: string
  description: string | null
  thumbnail: string | null
  sortOrder: number
  isFree: boolean
  /** Drafts are manageable but invisible to the public catalogue. */
  isPublished: boolean
  /** Unlisted courses are hidden from every catalogue list; direct link only
   *  (project-planning/unlisted-courses/PLAN.md). Only meaningful when published. */
  isUnlisted: boolean
  /** Number of videos attached to the course. */
  videoCount: number
  teaserVideo: { id: string; title: string; url: string; thumbnail: string } | null
  plans: Array<{
    id: string
    name: string
    pricePence: number | null
    isFree: boolean
    isActive: boolean
  }>
}

/** A video in a course's ordered list (GET /admin/courses/:id/videos). */
export interface AdminCourseVideo {
  id: string
  title: string
  url: string
  thumbnail: string
  /** Dense 1-based position within the course. */
  position: number
}

/** A row of the video library (GET /admin/videos). */
export interface AdminLibraryVideo {
  id: string
  title: string
  url: string
  thumbnail: string
  /** How many courses this video sits on (0 = detached). */
  courseCount: number
  courses: Array<{ id: string; title: string }>
}

/**
 * A row in the course video manager's local draft state (see
 * project-planning/admin-draft-video-editing/PLAN.md). The draft is the
 * desired final configuration; nothing is written until Save posts it to
 * /api/admin/courses/:id/apply-draft.
 */
export interface VideoDraft {
  /** Real video id, or the temp id for not-yet-created rows. */
  key: string
  /** Set only for not-yet-created rows (equals the key). */
  tempId?: string
  /** True for not-yet-created rows — renders the "New" badge. */
  isNew?: boolean
  title: string
  url: string
  thumbnail: string
}

/**
 * The editable course fields held by CourseDetailsForm's draft state
 * (see project-planning/admin-course-details/PLAN.md, D2). teaserVideoId is
 * deliberately absent — the teaser is managed in the video manager.
 */
export interface CourseDetailsDraft {
  title: string
  description: string
  thumbnail: string
  sortOrder: number
  isPublished: boolean
  isFree: boolean
  isUnlisted: boolean
}

/**
 * Field edits on an EXISTING course video inside the video draft. Persisted
 * by apply-draft (PATCH /admin/videos/:id per entry) on Save — never written
 * directly from the row's Edit modal.
 */
export interface UpdatedVideoDraft {
  videoId: string
  title?: string
  url?: string
  thumbnail?: string
}

/** GET /me — the caller's profile including the admin flag. */
export interface AdminProfile {
  id: string
  email: string
  displayName: string | null
  superAdmin: boolean
}