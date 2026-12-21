import Image from 'next/image'
import type { Course, CourseProgress } from '@/app/types/course'
import MediaCard from '@/app/components/molecules/MediaCard'
import { BodyText } from '@/app/components/atoms/text'

export default function CourseCard({
  course,
  progress,
}: {
  course: Course
  progress?: CourseProgress | null
}) {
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

  const showProgress = progress !== null && progress !== undefined && progress.total > 0
  const percent = showProgress ? Math.round((progress.watched / progress.total) * 100) : 0

  return (
    <MediaCard
      imageSection={imageSection}
      title={course.title}
      description={course.description}
      href={`/courses/${course.id}`}
      geometry="tall"
      actionContent={
        showProgress ? (
          <div className="flex flex-col gap-2">
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface)]"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-label={`${progress.watched} of ${progress.total} lessons watched`}
            >
              <div
                className="h-full rounded-full bg-[var(--color-brand)]"
                style={{ width: `${percent}%` }}
              />
            </div>
            <BodyText muted>
              {progress.watched} of {progress.total} lessons watched
            </BodyText>
          </div>
        ) : undefined
      }
    />
  )
}
