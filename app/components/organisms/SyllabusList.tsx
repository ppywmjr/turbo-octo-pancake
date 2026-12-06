import Link from 'next/link'
import type { Video } from '@/app/types/video'
import { BodyText, StatusBadge } from '@/app/components/atoms/text'

function LockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]"
      aria-hidden="true"
    >
      <path d="M12 1a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-1V6a5 5 0 0 0-5-5zm-3 5a3 3 0 1 1 6 0v3H9V6z" />
    </svg>
  )
}

/**
 * The course syllabus — the list of lesson titles.
 *
 * - `locked` (not enrolled): titles with a lock icon, no links. The videos
 *   themselves require enrollment.
 * - unlocked (enrolled): each title links to its video page and shows a
 *   Watched / In Progress badge where applicable.
 */
export default function SyllabusList({
  videos,
  courseId,
  locked = false,
}: {
  videos: Video[]
  courseId: string
  locked?: boolean
}) {
  if (locked) {
    return (
      <ul className="flex flex-col gap-2">
        {videos.map((video) => (
          <li
            key={video.id}
            className="flex items-center gap-3 rounded-full bg-[var(--color-surface)] px-4 py-3"
          >
            <LockIcon />
            <BodyText muted>{video.title}</BodyText>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <ul className="flex flex-col gap-2">
      {videos.map((video) => {
        const status = video.watched
          ? 'Watched'
          : video.progressSecs > 0
            ? 'In Progress'
            : null

        return (
          <li key={video.id} className="relative">
            <Link
              href={`/courses/${courseId}/videos/${video.id}`}
              aria-label={status ? `${video.title}, ${status}` : video.title}
              className="flex h-12 items-center rounded-full bg-[var(--color-surface)] px-4 pr-28 transition-colors hover:bg-[var(--color-surface-row-even)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand)]"
            >
              <BodyText muted>{video.title}</BodyText>
            </Link>
            {video.watched && <StatusBadge textContent="Watched" variant="watched" />}
            {!video.watched && video.progressSecs > 0 && (
              <StatusBadge textContent="In Progress" variant="in-progress" />
            )}
          </li>
        )
      })}
    </ul>
  )
}
