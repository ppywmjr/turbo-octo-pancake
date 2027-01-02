import { auth } from '@clerk/nextjs/server'

import type { Course, CoursesResponse } from '@/app/types/course'
import { serverFetch } from '@/app/lib/serverFetch'
import { pickCoursePlan, isActivationCodeOnlyPlan } from '@/app/lib/plans'

const LIMIT = 20

/**
 * Fetch one course (GET /courses/:id — public). The response carries the
 * course's commercial info in `plans[]` (active plans linked to the course).
 * The id is a *course* id — never a plan id.
 */
export async function fetchCourse(courseId: string): Promise<Course | null> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL

  if (!baseUrl) {
    return null
  }

  const url = new URL(`/courses/${courseId}`, baseUrl)

  const res = await serverFetch(url.toString(), {
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  })

  if (!res.ok) {
    throw new Error(`Course API responded with ${res.status}`)
  }

  const json = await res.json()
  // Real API returns { success: true, data: {...} }, mocks return the course directly
  const courseData = json.data ?? json
  return courseData as Course
}

/**
 * Fetch the public course catalogue (GET /courses — paginated). Every
 * published course with its commercial info attached (`plans[]`) — everything
 * a catalogue card needs, with no separate GET /plans required.
 */
export async function fetchCatalog(offset = 0): Promise<CoursesResponse> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL

  if (!baseUrl) {
    return { courses: [], hasMore: false, total: 0, offset, limit: LIMIT }
  }

  const url = new URL('/courses', baseUrl)
  url.searchParams.set('limit', String(LIMIT))
  url.searchParams.set('offset', String(offset))

  const res = await serverFetch(url.toString(), {
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  })

  if (!res.ok) {
    throw new Error(`Courses API responded with ${res.status}`)
  }

  const json = await res.json()
  const data = (Array.isArray(json) ? json : (json.data ?? [])) as Course[]
  const pagination = json.pagination as
    | { total: number; limit: number; offset: number; hasMore: boolean }
    | undefined

  return {
    courses: data,
    hasMore: pagination?.hasMore ?? false,
    total: pagination?.total ?? data.length,
    offset: pagination?.offset ?? offset,
    limit: pagination?.limit ?? LIMIT,
  }
}

/**
 * Courses to suggest in the "Find your next course" band shown at the bottom
 * of course detail and watch pages. Only courses with a payable subscription
 * plan qualify (free plans and activation-code-only courses can't be
 * subscribed to), minus the course being viewed and anything a signed-in
 * viewer already owns (GET /me/courses). Signed-out viewers skip the
 * ownership lookup. Throws only when the catalog itself fails — an ownership
 * lookup failure degrades to "owns nothing" rather than hiding the band.
 */
export async function fetchSuggestedCourses({
  excludeCourseId,
  userId,
}: {
  excludeCourseId: string
  userId?: string | null
}): Promise<Course[]> {
  const { courses } = await fetchCatalog()
  const ownedIds = userId
    ? new Set(
        (await fetchCourses().catch(() => ({ courses: [] as Course[] }))).courses.map(
          (course) => course.id,
        ),
      )
    : new Set<string>()

  return courses.filter((course) => {
    if (course.id === excludeCourseId || ownedIds.has(course.id)) return false
    const plan = pickCoursePlan(course.plans)
    return plan !== null && !plan.isFree && !isActivationCodeOnlyPlan(plan)
  })
}

/**
 * The signed-in user's courses (GET /me/courses). This is the only correct
 * source of subscription state: a course listed here means the user has an
 * active subscription to a plan that grants access to it.
 */
export async function fetchCourses(offset = 0): Promise<CoursesResponse> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL

  if (!baseUrl) {
    return { courses: [], hasMore: false, total: 0, offset, limit: LIMIT }
  }

  const url = new URL('/me/courses', baseUrl)
  url.searchParams.set('limit', String(LIMIT))
  url.searchParams.set('offset', String(offset))

  const { getToken } = await auth()
  const token = await getToken()
  if (!token) {
    throw new Error('User is not authenticated')
  }

  const res = await serverFetch(url.toString(), {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
  })

  if (!res.ok) {
    throw new Error(`Courses API responded with ${res.status}`)
  }

  const json = await res.json()
  const data = json.data as Course[]
  const pagination = json.pagination as {
    total: number
    limit: number
    offset: number
    hasMore: boolean
  }

  return {
    courses: data,
    hasMore: pagination.hasMore,
    total: pagination.total,
    offset: pagination.offset,
    limit: pagination.limit,
  }
}