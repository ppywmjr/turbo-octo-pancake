import { auth } from '@clerk/nextjs/server'

import type { Video } from '@/app/types/video'
import type { CourseProgress } from '@/app/types/course'
import { serverFetch } from '@/app/lib/serverFetch'

export async function fetchCourseVideos(courseId: string): Promise<Video[]>
export async function fetchCourseVideos(courseId: string, videoId: string): Promise<Video | null>
export async function fetchCourseVideos(
  courseId: string,
  videoId?: string,
): Promise<Video[] | Video | null> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL

  if (!baseUrl) return videoId ? null : []

  const path = videoId
    ? `/me/courses/${courseId}/videos/${videoId}`
    : `/me/courses/${courseId}/videos`
  const url = new URL(path, baseUrl).toString()

  const { getToken } = await auth()
  const token = await getToken()
  if (!token) {
    throw new Error('User is not authenticated')
  }

  const res = await serverFetch(url, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
  })
  if (!res.ok) {
    throw new Error(`Course videos API responded with ${res.status}`)
  }

  const json = await res.json()
  if (videoId) {
    return {
      id: json.data.id,
      title: json.data.title,
      url: json.data.url,
      thumbnail: json.data.thumbnail,
      watched: json.data.watched,
      progressSecs: json.data.progressSecs ?? 0,
    } satisfies Video
  }

  return json.data.map((item: Record<string, unknown>) => ({
    id: item.id as string,
    title: item.title as string,
    url: item.url as string,
    thumbnail: item.thumbnail as string,
    watched: item.watched as boolean,
    progressSecs: (item.progressSecs as number) ?? 0,
  })) satisfies Video[]
}

/**
 * Fetch a course's syllabus (video list) without authentication.
 *
 * Used by the course detail page to show a locked syllabus preview to users
 * who are not enrolled. The upstream endpoint is public — video titles are
 * visible to everyone, but watching the videos requires enrollment.
 */
export async function fetchCourseSyllabus(courseId: string): Promise<Video[]> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL

  if (!baseUrl) return []

  const url = new URL(`/courses/${courseId}/videos`, baseUrl).toString()

  const res = await serverFetch(url, {
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  })
  if (!res.ok) {
    throw new Error(`Course syllabus API responded with ${res.status}`)
  }

  const json = await res.json()
  const data = Array.isArray(json) ? json : (json.data ?? [])

  return data.map((item: Record<string, unknown>) => ({
    id: item.id as string,
    title: item.title as string,
    url: item.url as string,
    thumbnail: item.thumbnail as string,
    watched: item.watched as boolean,
    progressSecs: (item.progressSecs as number) ?? 0,
  })) satisfies Video[]
}

/**
 * Fetch a course's watched/total lesson counts for progress display.
 * Returns null when the videos can't be fetched.
 */
export async function fetchCourseProgress(courseId: string): Promise<CourseProgress | null> {
  try {
    const videos = await fetchCourseVideos(courseId)
    return {
      watched: videos.filter((v) => v.watched).length,
      total: videos.length,
    }
  } catch {
    return null
  }
}
