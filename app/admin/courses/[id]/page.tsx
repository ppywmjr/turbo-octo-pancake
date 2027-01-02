import { redirect } from 'next/navigation'

import {
  fetchAdminCourse,
  fetchAdminCourseVideos,
  fetchAdminDripEmailTemplates,
} from '@/app/lib/admin'
import { SectionHeading } from '@/app/components/atoms/text'
import ButtonBack from '@/app/components/atoms/ButtonBack'
import CourseVideoManager from '@/app/components/organisms/admin/CourseVideoManager'
import CourseDetailsForm from '@/app/components/organisms/admin/CourseDetailsForm'
import DripEmailTemplates from '@/app/components/organisms/admin/DripEmailTemplates'

/**
 * Course admin page: the course-details form (D2 fields, Save/Discard, with
 * a confirm step on draft→live publishing) above the course video manager
 * (R2/R3: ordered video list with drag-and-drop reordering, add-existing /
 * add-new modals, per-row edit, detach and teaser actions), and — on daily
 * drip courses only — the per-day Resend email-template section at the
 * bottom.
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

  // Drip courses only: the configured per-day Resend email templates. A
  // failed fetch degrades to "nothing configured" (the course fetch above
  // already proved the backend is reachable, so this is a narrow edge).
  const dripTemplates =
    course.releaseMode === 'daily_drip'
      ? ((await fetchAdminDripEmailTemplates(courseId)) ?? [])
      : []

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
        {course.isPublished && course.isUnlisted && (
          <span className="text-xs font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 bg-[var(--color-surface-row-even)] text-[var(--color-text-muted)]">
            Unlisted
          </span>
        )}
      </div>
      <CourseDetailsForm course={course} />
      <CourseVideoManager
        courseId={course.id}
        videos={videos}
        teaserVideoId={course.teaserVideo?.id ?? null}
      />
      {course.releaseMode === 'daily_drip' && (
        <DripEmailTemplates
          courseId={course.id}
          dayCount={course.videoReleaseDayCount ?? course.videoCount}
          templates={dripTemplates}
        />
      )}
    </>
  )
}