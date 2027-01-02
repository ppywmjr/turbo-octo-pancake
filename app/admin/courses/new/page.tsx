import { SectionHeading, BodyText } from '@/app/components/atoms/text'
import ButtonBack from '@/app/components/atoms/ButtonBack'
import CourseCreateForm from '@/app/components/organisms/admin/CourseCreateForm'

/**
 * Course creation page (unlisted-courses PLAN, D8). Reuses the course
 * update page's layout: the details form on top, the video manager below —
 * but disabled, because videos need a course to attach to. Saving the form
 * POSTs to /api/admin/courses and navigates to /admin/courses/:id, where
 * the real (enabled) video manager takes over.
 *
 * The static segment `new` wins over the dynamic /admin/courses/[id] route,
 * so no existing page is affected.
 */
export default function AdminNewCoursePage() {
  return (
    <>
      <ButtonBack href="/admin">Back to courses</ButtonBack>
      <SectionHeading>New course</SectionHeading>
      <BodyText>
        Save the course first — the video manager unlocks once the course
        exists.
      </BodyText>

      <CourseCreateForm />

      {/* Disabled placeholder for the video manager: same section chrome as
          the real manager on /admin/courses/[id], inert until the course
          exists. */}
      <section
        aria-label="Video manager (unavailable until the course is saved)"
        className="mt-6 rounded-2xl border border-[var(--color-surface-row-even)] bg-[var(--color-white)] p-5 opacity-60"
      >
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
          Video manager
        </h2>
        <p className="mt-2 text-sm text-[var(--color-text-muted)]">
          Available after the course is saved.
        </p>
      </section>
    </>
  )
}