import Card, { CARD_GEOMETRY, type CardGeometry } from '@/app/components/atoms/Card'

export default function MediaCardSkeleton({
    geometry = 'default',
}: {
    /** Must match the geometry of the card it stands in for. */
    geometry?: CardGeometry
}) {
    const { imageAspectRatio } = CARD_GEOMETRY[geometry]
    return (
        <Card>
            <div className={`relative w-full ${imageAspectRatio} overflow-hidden bg-[var(--color-surface)] animate-pulse`}>
                <div className="w-full h-full bg-[var(--color-surface)] opacity-70" />
            </div>
            <div className="flex flex-col gap-2 p-4">
                <div className="h-5 bg-[var(--color-surface)] opacity-70 rounded w-3/4 animate-pulse" />
                <div className="h-4 bg-[var(--color-surface)] opacity-70 rounded w-full animate-pulse" />
            </div>
        </Card>
    )
}