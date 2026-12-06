import Image from 'next/image'
import type { Plan } from '@/app/types/plan'
import { formatPlanPrice } from '@/app/lib/plans'
import Card from '@/app/components/atoms/Card'
import { CardTitle, BodyText, PriceText } from '@/app/components/atoms/text'

/**
 * A course catalog card: thumbnail, title, description and price.
 * The whole card links to the course detail page — the place to subscribe.
 */
export default function CourseCatalogCard({ plan }: { plan: Plan }) {
  const imageSection = plan.thumbnail ? (
    <Image
      src={plan.thumbnail}
      alt={plan.name}
      fill
      className="object-cover"
      unoptimized
    />
  ) : (
    <span className="text-[var(--color-text-muted)] text-4xl select-none">🎓</span>
  )

  return (
    <Card href={`/courses/${plan.id}`} aspectRatio="aspect-[4/3]" ariaLabel={plan.name}>
      <div className="relative w-full flex-[3] overflow-hidden bg-[var(--color-surface)]">
        {imageSection}
      </div>
      <div className="flex flex-col flex-[1] gap-2 p-4 bg-[var(--color-surface-text)]">
        <CardTitle as="h3">{plan.name}</CardTitle>
        {plan.description && (
          <BodyText muted lineClamp={3}>
            {plan.description}
          </BodyText>
        )}
        <PriceText>{formatPlanPrice(plan)}</PriceText>
      </div>
    </Card>
  )
}
