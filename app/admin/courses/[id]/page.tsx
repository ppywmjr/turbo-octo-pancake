import { redirect } from 'next/navigation'

import { fetchAdminCourse, fetchAdminCourseVideos } from '@/app/lib/admin'
import { SectionHeading } from '@/app/components/atoms/text'
import ButtonBack from '@/app/components/atoms/ButtonBack'
import CourseVideoManager from '@/app/components/organisms/admin/CourseVideoManager'

/**
 * Course video manager (R2/R3): the ordered video list with drag-and-drop
 * reordering, add-existing / add-new modals, detach and teaser actions.
 *
 * Server component — loads course + videos from the admin API (the layout
 * already gated super-admin access) and hands the data to the client
 * manager, which owns all mutations via the /api/admin BFF.
 */
export default async function AdminCourseVideosPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: courseId } = await params

  const [course, videos] = await Promise.all([
    fetchAdminCourse(courseId),
    fetchAdminCourseVideos(courseId),
  ])

  if (!course || videos === null) {
    redirect('/admin')
  }

  return (
    <>
      <ButtonBack href="/admin">Back to courses</ButtonBack>
      <div className="flex items-center gap-3 flex-wrap">
        <SectionHeading>{course.title}</SectionHeading>
        {!course.isPublished && (
          <span className="text-xs font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 bg-[var(--color-surface-row-even)] text-[var(--color-text-muted)]">
            Draft
          </span>
        )}
      </div>
      <CourseVideoManager
        courseId={course.id}
        videos={videos}
        teaserVideoId={course.teaserVideo?.id ?? null}
      />
    </>
  )
}