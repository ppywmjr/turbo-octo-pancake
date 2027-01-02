import type { ReactNode } from 'react'
import Card, { CARD_GEOMETRY, type CardGeometry } from '@/app/components/atoms/Card'
import { CardTitle, BodyText } from '@/app/components/atoms/text'

export default function MediaCard({
    imageSection,
    title,
    description,
    href,
    ariaLabel,
    actionContent,
    geometry = 'default',
}: {
    imageSection: ReactNode
    title: string
    description?: string | null
    href?: string
    ariaLabel?: string
    actionContent?: ReactNode
    /** Card geometry variant — see CARD_GEOMETRY (course cards use 'tall'). */
    geometry?: CardGeometry
}) {
    const { imageAspectRatio } = CARD_GEOMETRY[geometry]

    const cardContent = (
        <>
            <div className={`relative w-full ${imageAspectRatio} overflow-hidden bg-[var(--color-surface)]`}>
                {imageSection}
            </div>
            <div className="flex flex-col gap-2 p-4 bg-[var(--color-surface-text)]">
                <CardTitle>{title}</CardTitle>
                {description && (
                    <BodyText muted lineClamp={3}>
                        {description}
                    </BodyText>
                )}
            </div>
        </>
    )

    if (href) {
        return (
            <Card href={href} ariaLabel={ariaLabel}>
                {cardContent}
                {actionContent && (
                    <div className="px-4 pb-4 mt-auto">
                        {actionContent}
                    </div>
                )}
            </Card>
        )
    }

    return (
        <Card ariaLabel={ariaLabel}>
            {cardContent}
            {actionContent && (
                <div className="px-4 pb-4 mt-auto">
                    {actionContent}
                </div>
            )}
        </Card>
    )
}