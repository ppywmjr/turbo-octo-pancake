import BodyText from '@/app/components/atoms/text/BodyText'
import ButtonLink from '@/app/components/atoms/ButtonLink'

/**
 * Shown on the watch page when a logged-out (or non-enrolled) visitor is
 * watching a paid course's free teaser video. Points them at the course
 * detail page, which carries the pricing and subscribe actions.
 */
export default function VideoUnlockCta({ courseId }: { courseId: string }) {
  return (
    <div className="flex w-full flex-col gap-3 rounded-xl bg-[var(--color-surface)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <BodyText>
        This is a free preview. Subscribe to watch the full course.
      </BodyText>
      <ButtonLink href={`/courses/${courseId}`} variant="primary" size="sm">
        See course &amp; pricing
      </ButtonLink>
    </div>
  )
}