import Image from 'next/image'
import type { Video } from '@/app/types/video'
import MediaCard from '@/app/components/molecules/MediaCard'
import { StatusBadge, BodyText } from '@/app/components/atoms/text'

/**
 * Formats a drip-release instant (ISO, London-midnight anchored) as a
 * human unlock date in the course's timezone, e.g. "18 January 2027".
 * Returns null for unparseable values so the card simply omits the line.
 */
function formatUnlockDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/London',
  }).format(date)
}

function LockIcon({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 1a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-1V6a5 5 0 0 0-5-5zm-3 5a3 3 0 1 1 6 0v3H9V6z" />
    </svg>
  )
}

/**
 * A single video within a course.
 *
 * - Unlocked (enrolled): the video thumbnail with a play overlay and a Watched /
 *   In Progress badge, linking to the video's player page via `cardHref`.
 * - Locked (not enrolled): no link, a padlock overlay instead of the play
 *   button, and `lockedThumbnail` (the course thumbnail) instead of the
 *   per-video thumbnail — the video itself is unavailable without enrollment.
 */
export default function VideoCard({
  video,
  cardHref,
  locked = false,
  lockedThumbnail,
}: {
  video: Video
  cardHref?: string
  locked?: boolean
  lockedThumbnail?: string | null
}) {
  if (locked) {
    const imageSection = (
      <>
        {lockedThumbnail && (
          <Image
            src={lockedThumbnail}
            alt={video.title}
            fill
            className="object-cover"
            unoptimized
          />
        )}

        {/* Padlock overlay */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="bg-[var(--color-overlay-surface)] rounded-full p-3">
            <LockIcon className="w-6 h-6 text-[var(--color-white)]" />
          </div>
        </div>
      </>
    )

    // Daily-drip courses tell enrolled buyers *when* a locked video arrives;
    // everyone else just sees the padlock.
    const unlockLabel = formatUnlockDate(video.releasedAt)

    return (
      <MediaCard
        imageSection={imageSection}
        title={video.title}
        description={video.description}
        ariaLabel={video.title}
        actionContent={
          unlockLabel ? (
            <BodyText muted>{`Unlocks ${unlockLabel}`}</BodyText>
          ) : undefined
        }
      />
    )
  }

  const statusLabel = video.watched
    ? 'Watched'
    : video.progressSecs > 0
      ? `In Progress, ${video.progressSecs} seconds watched`
      : null

  const ariaLabel = statusLabel
    ? `${video.title}, ${statusLabel}`
    : video.title

  const imageSection = (
    <>
      <Image
        src={video.thumbnail}
        alt={video.title}
        fill
        className="object-cover group-hover:scale-105 transition-transform duration-300"
        unoptimized
      />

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

      {/* Status badge */}
      {video.watched && (
        <StatusBadge textContent="Watched" variant="watched" />
      )}
      {!video.watched && video.progressSecs > 0 && (
        <StatusBadge textContent="In Progress" variant="in-progress" />
      )}
    </>
  )

  return (
    <MediaCard
      imageSection={imageSection}
      title={video.title}
      description={video.description}
      href={cardHref}
      ariaLabel={ariaLabel}
    />
  )
}