import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { fetchCourse, fetchCatalog, fetchCourses } from '@/app/lib/courses'
import { fetchCourseVideos, fetchPublicCourseVideo } from '@/app/lib/courseVideos'
import { pickCoursePlan, isActivationCodeOnlyPlan } from '@/app/lib/plans'
import { getYouTubeVideoId } from '@/app/lib/youtube'
import YoutubePlayer from '@/app/components/organisms/YoutubePlayer'
import VideoUnlockCta from '@/app/components/molecules/VideoUnlockCta'
import CourseCatalogCard from '@/app/components/organisms/CourseCatalogCard'
import CenterLayout from '@/app/components/templates/CenterLayout'
import CardsGrid from '@/app/components/templates/CardsGrid'
import ButtonBack from '@/app/components/atoms/ButtonBack'
import { SectionHeading, BodyText } from '@/app/components/atoms/text'
import type { Course } from '@/app/types/course'
import type { Video } from '@/app/types/video'

/**
 * Watch page. Two flows:
 *
 * - Subscription videos for signed-in users: the authenticated /me endpoint,
 *   with progress reporting and the usual unauthorized redirect on 401.
 * - Free-to-watch videos (free courses, or a paid course's teaser): the public
 *   endpoint, no auth needed, no progress reporting. Logged-out visitors who
 *   land on a locked video are redirected to the course detail page, which is
 *   where they can subscribe. A free course's video (the "free sampler" from
 *   the home page) also offers a "Learn more" catalog below the player — the
 *   same course cards as the home page, restricted to courses with a payable
 *   subscription plan (activation-code-only courses can't be subscribed to) and
 *   minus anything a signed-in viewer already owns.
 */
export default async function CourseVideoPage({
  params,
}: {
  params: Promise<{ id: string; videoId: string }>
}) {
  const { id: courseId, videoId } = await params
  const { userId } = await auth()

  let courseTitle = 'Course videos'
  let courseIsFree = false
  let isTeaser = false
  try {
    const course = await fetchCourse(courseId)
    if (course) {
      courseTitle = course.title
      courseIsFree = course.isFree
      isTeaser = course.teaserVideo?.id === videoId
    }
  } catch {
    // If we can't fetch the course, fall back to a default title
  }

  // Free-course videos and a paid course's teaser are watchable through the
  // public endpoint by anyone (signed-in or not). Everything else needs a
  // subscription.
  const isFreeToWatch = courseIsFree || isTeaser

  // Subscription video with a signed-in user — authenticated flow with progress.
  if (userId && !isFreeToWatch) {
    let video
    try {
      video = await fetchCourseVideos(courseId, videoId)
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      if (msg === 'User is not authenticated' || msg.includes('responded with 401')) {
        redirect('/?error=unauthorized')
      }
      return (
        <CenterLayout>
          <>
            <ButtonBack href={`/courses/${courseId}`}>Back to course</ButtonBack>
            <BodyText muted>Failed to load video. Please try again later.</BodyText>
          </>
        </CenterLayout>
      )
    }

    if (!video) {
      return <VideoNotFound courseId={courseId} />
    }

    const ytVideoId = getYouTubeVideoId(video.url)

    return (
      <WatchLayout
        courseId={courseId}
        courseTitle={courseTitle}
        video={video}
        ytVideoId={ytVideoId}
      >
        {ytVideoId && (
          <YoutubePlayer
            videoId={videoId}
            ytVideoId={ytVideoId}
            title={video.title}
            initialProgressSecs={video.progressSecs}
            courseId={courseId}
          />
        )}
      </WatchLayout>
    )
  }

  // Public flow — logged-out visitors, or any viewer on a free course.
  let result
  try {
    result = await fetchPublicCourseVideo(courseId, videoId)
  } catch {
    return (
      <CenterLayout>
        <>
          <ButtonBack href={`/courses/${courseId}`}>Back to course</ButtonBack>
          <BodyText muted>Failed to load video. Please try again later.</BodyText>
        </>
      </CenterLayout>
    )
  }

  if (result.status === 'forbidden') {
    // Locked video — send the visitor to the course page to subscribe.
    redirect(`/courses/${courseId}`)
  }

  if (result.status === 'not_found') {
    return <VideoNotFound courseId={courseId} />
  }

  const video = result.video
  const ytVideoId = getYouTubeVideoId(video.url)

  // Free-sampler playback is the discovery moment: suggest the catalog below
  // the player. Only courses with a payable subscription plan are listed
  // (see pickCoursePlan / isActivationCodeOnlyPlan); a catalog failure simply
  // hides the section. Signed-in viewers also skip the current course and
  // anything they already own (GET /me/courses); signed-out viewers see the
  // same list with no ownership lookup.
  let learnMoreCourses: Course[] = []
  if (courseIsFree) {
    try {
      const { courses } = await fetchCatalog()
      const ownedIds = userId
        ? new Set(
            (await fetchCourses().catch(() => ({ courses: [] as Course[] }))).courses.map(
              (course) => course.id,
            ),
          )
        : new Set<string>()
      learnMoreCourses = courses.filter((course) => {
        if (course.id === courseId || ownedIds.has(course.id)) return false
        const plan = pickCoursePlan(course.plans)
        return plan !== null && !plan.isFree && !isActivationCodeOnlyPlan(plan)
      })
    } catch {
      learnMoreCourses = []
    }
  }

  return (
    <WatchLayout
      courseId={courseId}
      courseTitle={courseTitle}
      video={video}
      ytVideoId={ytVideoId}
      showUnlockCta={!courseIsFree}
      learnMoreCourses={learnMoreCourses}
    >
      {ytVideoId && (
        <YoutubePlayer
          videoId={videoId}
          ytVideoId={ytVideoId}
          title={video.title}
          courseId={courseId}
          trackProgress={false}
        />
      )}
    </WatchLayout>
  )
}

/** Shared shell for both watch flows: back link, heading, player or fallback. */
function WatchLayout({
  courseId,
  courseTitle,
  video,
  ytVideoId,
  showUnlockCta = false,
  learnMoreCourses = [],
  children,
}: {
  courseId: string
  courseTitle: string
  video: Video
  ytVideoId: string | null
  showUnlockCta?: boolean
  /** Courses with a payable subscription, offered under "Learn more". */
  learnMoreCourses?: Course[]
  children: React.ReactNode
}) {
  return (
    <CenterLayout>
      <>
        <ButtonBack href={`/courses/${courseId}`}>Back to course</ButtonBack>

        <SectionHeading>{courseTitle} - {video.title}</SectionHeading>

        {ytVideoId ? (
          children
        ) : (
          <div className="w-full aspect-video rounded-2xl bg-[var(--color-surface)] flex items-center justify-center">
            <BodyText muted>Unable to embed this video.</BodyText>
          </div>
        )}

        {showUnlockCta && <VideoUnlockCta courseId={courseId} />}

        {learnMoreCourses.length > 0 && (
          <section className="w-full flex flex-col gap-6">
            <SectionHeading as="h3">Learn more</SectionHeading>
            <CardsGrid>
              {learnMoreCourses.map((course) => (
                <CourseCatalogCard key={course.id} course={course} />
              ))}
            </CardsGrid>
          </section>
        )}
      </>
    </CenterLayout>
  )
}

function VideoNotFound({ courseId }: { courseId: string }) {
  return (
    <CenterLayout>
      <>
        <ButtonBack href={`/courses/${courseId}`}>Back to course</ButtonBack>
        <BodyText muted>Video not found.</BodyText>
      </>
    </CenterLayout>
  )
}