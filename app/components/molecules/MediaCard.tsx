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
    const { aspectRatio, imageFlex, bodyFlex } = CARD_GEOMETRY[geometry]

    const cardContent = (
        <>
            <div className={`relative w-full ${imageFlex} overflow-hidden bg-[var(--color-surface)]`}>
                {imageSection}
            </div>
            <div className={`flex flex-col ${bodyFlex} gap-2 p-4 bg-[var(--color-surface-text)]`}>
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
            <Card href={href} aspectRatio={aspectRatio} ariaLabel={ariaLabel}>
                {cardContent}
                {actionContent && (
                    <div className="px-4 pb-4">
                        {actionContent}
                    </div>
                )}
            </Card>
        )
    }

    return (
        <Card aspectRatio={aspectRatio} ariaLabel={ariaLabel}>
            {cardContent}
            {actionContent && (
                <div className="px-4 pb-4">
                    {actionContent}
                </div>
            )}
        </Card>
    )
}