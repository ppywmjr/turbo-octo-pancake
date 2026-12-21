import Image from 'next/image'
import type { Course } from '@/app/types/course'
import { pickCoursePlan, formatPlanPrice, isActivationCodeOnlyPlan } from '@/app/lib/plans'
import Card, { CARD_GEOMETRY } from '@/app/components/atoms/Card'
import { CardTitle, BodyText, PriceText } from '@/app/components/atoms/text'

/**
 * A course catalog card: thumbnail, title, description and price. Built from
 * the public GET /courses payload — the price line uses the course's linked
 * plans (see pickCoursePlan for the multi-plan rule). Courses with no active
 * plan — or with only activation-code-only plans (invite-only, no purchasable
 * price) — render without a price; the detail page explains the invite-only
 * access. The whole card links to the course detail page (keyed by course id)
 * — the place to subscribe.
 */
export default function CourseCatalogCard({ course }: { course: Course }) {
  const plan = pickCoursePlan(course.plans)
  const showPrice = plan !== null && !isActivationCodeOnlyPlan(plan)

  const imageSection = course.thumbnail ? (
    <Image
      src={course.thumbnail}
      alt={course.title}
      fill
      className="object-cover"
      unoptimized
    />
  ) : (
    <span className="text-[var(--color-text-muted)] text-4xl select-none">🎓</span>
  )

  return (
    <Card
      href={`/courses/${course.id}`}
      aspectRatio={CARD_GEOMETRY.tall.aspectRatio}
      ariaLabel={course.title}
    >
      <div className={`relative w-full ${CARD_GEOMETRY.tall.imageFlex} overflow-hidden bg-[var(--color-surface)]`}>
        {imageSection}
      </div>
      <div className={`flex flex-col ${CARD_GEOMETRY.tall.bodyFlex} gap-2 p-4 bg-[var(--color-surface-text)]`}>
        <CardTitle as="h3">{course.title}</CardTitle>
        {course.description && (
          <BodyText muted lineClamp={3}>
            {course.description}
          </BodyText>
        )}
        {showPrice && plan && <PriceText>{formatPlanPrice(plan)}</PriceText>}
      </div>
    </Card>
  )
}