import Link from 'next/link'
import type { ReactNode } from 'react'

/**
 * Standard card geometries, shared by every card built from this atom
 * (`MediaCard`, `CourseCatalogCard`, skeletons) so variants stay consistent.
 *
 * The aspect ratio applies to the thumbnail itself, not the whole card: the
 * text area below (and any action content such as a progress bar) always
 * renders at its natural height. That means the image never steals space from
 * the text, and adding or removing the action content leaves the image and
 * text area exactly the same — the card just gets taller.
 *
 * - `default`: 16:9 thumbnail — the classic video-card look.
 * - `tall`: 480x265 thumbnail — the native course-thumbnail size, so the
 *   image shows in full with neither cropping nor letterbox bars.
 */
export const CARD_GEOMETRY = {
    default: { imageAspectRatio: 'aspect-video' },
    tall: { imageAspectRatio: 'aspect-[480/265]' },
} as const

export type CardGeometry = keyof typeof CARD_GEOMETRY

const BASE_CLASS =
    'group flex flex-col h-full rounded-2xl overflow-hidden bg-[var(--color-white)] shadow-sm hover:shadow-lg transition-shadow'

export default function Card({
    href,
    children,
    ariaLabel,
}: {
    href?: string
    children: ReactNode
    ariaLabel?: string
}) {
    if (href) {
        return (
            <Link href={href} className={BASE_CLASS} aria-label={ariaLabel} prefetch={true}>
                {children}
            </Link>
        )
    }

    return (
        <div className={BASE_CLASS} aria-label={ariaLabel}>
            {children}
        </div>
    )
}