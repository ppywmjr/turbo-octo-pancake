import { redirect } from 'next/navigation'

import { fetchAdminCourses } from '@/app/lib/admin'
import { SectionHeading, BodyText } from '@/app/components/atoms/text'
import ButtonLink from '@/app/components/atoms/ButtonLink'
import RunDripEmailsButton from '@/app/components/organisms/admin/RunDripEmailsButton'

/**
 * Admin course catalogue (R2: "see existing courses, then navigate into
 * one"). Server component: loads every course — published and drafts — from
 * GET /admin/courses and renders one row per course with its publication
 * badge, video count and a link into the video manager.
 *
 * Course create/edit UI is a deliberate follow-up (plan decision 4); the
 * POST/PATCH /courses endpoints already exist behind requireAdmin.
 */
export default async function AdminCoursesPage() {
  const courses = await fetchAdminCourses()

  // null = backend unreachable or session problem; the layout already gated
  // admin access, so this is an infrastructure error, not a permission one.
  if (courses === null) {
    redirect('/?error=unauthorized')
  }

  return (
    <>
      <SectionHeading>Courses</SectionHeading>
      <BodyText>
        Manage a course&apos;s videos: add new or existing videos, reorder by
        dragging, set the free teaser.
      </BodyText>

      <div className="mb-4 flex items-center gap-3 flex-wrap">
        <ButtonLink href="/admin/courses/new" variant="primary" size="sm">
          Create course
        </ButtonLink>
        <RunDripEmailsButton />
      </div>

      {courses.length === 0 ? (
        <p className="text-[var(--color-text-muted)]">No courses yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {courses.map((course) => (
            <li
              key={course.id}
              className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-[var(--color-surface-row-even)] bg-[var(--color-white)] px-5 py-4"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-semibold text-[var(--color-text-primary)] truncate">
                    {course.title}
                  </h2>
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
                  {course.isFree && (
                    <span className="text-xs font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 bg-[var(--color-brand)]/20 text-[var(--color-text-primary)]">
                      Free
                    </span>
                  )}
                </div>
                <p className="text-sm text-[var(--color-text-muted)] mt-1">
                  {course.videoCount} {course.videoCount === 1 ? 'video' : 'videos'}
                  {course.plans.length > 0 && ` · ${course.plans.length} plan${course.plans.length === 1 ? '' : 's'}`}
                </p>
              </div>
              <ButtonLink href={`/admin/courses/${course.id}`} variant="secondary" size="sm">
                Edit course
              </ButtonLink>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}