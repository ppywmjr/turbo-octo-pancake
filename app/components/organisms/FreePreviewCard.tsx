import Image from 'next/image'
import type { Course } from '@/app/types/course'
import Card from '@/app/components/atoms/Card'
import { CardTitle, BodyText } from '@/app/components/atoms/text'

/**
 * Featured "free lesson" card for the signed-out home page: one wide 16:9
 * feature whose whole body is the link — no separate button. The section
 * around it carries the aria-label "Watch for free" instead of a heading.
 *
 * - Free course (`isFree`): links to the course detail page, where every
 *   lesson is playable — unless it has exactly one video (passed as
 *   `firstVideoId`), in which case the card links straight to that video's
 *   watch page.
 * - Paid course with a teaser video: links straight to the teaser's watch
 *   page, so a click lands the visitor in front of a playing video.
 *
 * Callers must only render this for courses that actually have free content
 * (a free course, or a teaser video). The caller owns the card's max-width.
 */
export default function FreePreviewCard({
  course,
  firstVideoId,
}: {
  course: Course
  /**
   * The id of the free course's only video, when it has exactly one video —
   * the card then skips the course detail page and links straight to the
   * watch page. Null/undefined falls back to the course detail page.
   */
  firstVideoId?: string | null
}) {
  const isFreeCourse = course.isFree
  const href =
    !isFreeCourse && course.teaserVideo
      ? `/courses/${course.id}/videos/${course.teaserVideo.id}`
      : isFreeCourse && firstVideoId
        ? `/courses/${course.id}/videos/${firstVideoId}`
        : `/courses/${course.id}`
  const badge = isFreeCourse ? 'Free' : 'Free preview'

  return (
    <Card
      href={href}
      ariaLabel={`${course.title} — ${isFreeCourse ? 'Free course' : 'Free preview'}`}
    >
      <div className="relative w-full aspect-video overflow-hidden bg-[var(--color-surface)]">
        {course.thumbnail ? (
          <Image
            src={course.thumbnail}
            alt={course.title}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-300"
            unoptimized
          />
        ) : (
          <span className="text-[var(--color-text-muted)] text-4xl select-none">🎓</span>
        )}

        {/* Play button overlay */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="bg-[var(--color-overlay-surface)] rounded-full p-3 group-hover:bg-[var(--color-overlay-surface-hover)] transition-colors">
            <svg
              className="w-6 h-6 text-[var(--color-white)]"
              fill="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>

        {/* Free / free-preview badge */}
        <span
          className="absolute top-5 right-5 z-10 text-xs font-bold px-2 py-0.5 rounded-full bg-[var(--color-brand)] text-[var(--color-black)] w-[100px] text-center"
          aria-hidden="true"
        >
          {badge}
        </span>
      </div>
      <div className="flex flex-col gap-1.5 p-5 bg-[var(--color-surface-text)]">
        <CardTitle as="h2">{course.title}</CardTitle>
        {course.description && (
          <BodyText muted lineClamp={2}>
            {course.description}
          </BodyText>
        )}
      </div>
    </Card>
  )
}