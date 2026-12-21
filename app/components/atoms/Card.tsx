import Link from 'next/link'
import type { ReactNode } from 'react'

/**
 * Standard card geometries, shared by every card built from this atom
 * (`MediaCard`, `CourseCatalogCard`, skeletons) so variants stay consistent.
 *
 * - `default`: a 4:3 card split 3:1 between image and text area.
 * - `tall`: 1/8 taller overall (32:27) with the extra height going entirely
 *   to the image — the 7:2 split keeps the text area exactly as tall as in
 *   `default` (1/8 of a 4:3 card is 3/32 of the width; 3/4 → 27/32 total,
 *   image 3/4 → 7/9 of it, text stays at 1/4·3/4 = 3/16 of the width).
 */
export const CARD_GEOMETRY = {
    default: { aspectRatio: 'aspect-[4/3]', imageFlex: 'flex-[3]', bodyFlex: 'flex-[1]' },
    tall: { aspectRatio: 'aspect-[32/27]', imageFlex: 'flex-[7]', bodyFlex: 'flex-[2]' },
} as const

export type CardGeometry = keyof typeof CARD_GEOMETRY

const BASE_CLASS =
    'group flex flex-col h-full rounded-2xl overflow-hidden bg-[var(--color-white)] shadow-sm hover:shadow-lg transition-shadow'

export default function Card({
    href,
    children,
    aspectRatio,
    ariaLabel,
}: {
    href?: string
    children: ReactNode
    aspectRatio?: string
    ariaLabel?: string
}) {
    const classes = [BASE_CLASS]
    if (aspectRatio) {
        classes.push(aspectRatio)
    }
    const className = classes.join(' ')

    if (href) {
        return (
            <Link href={href} className={className} aria-label={ariaLabel} prefetch={true}>
                {children}
            </Link>
        )
    }

    return (
        <div className={className} aria-label={ariaLabel}>
            {children}
        </div>
    )
}
