import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { fetchCourse, fetchSuggestedCourses } from '@/app/lib/courses'
import {
  fetchCourseVideos,
  fetchCourseSyllabus,
  fetchPublicCourseVideo,
} from '@/app/lib/courseVideos'
import { getYouTubeVideoId } from '@/app/lib/youtube'
import YoutubePlayer from '@/app/components/organisms/YoutubePlayer'
import VideoUnlockCta from '@/app/components/molecules/VideoUnlockCta'
import CourseSuggestions from '@/app/components/molecules/CourseSuggestions'
import CenterLayout from '@/app/components/templates/CenterLayout'
import ButtonBack from '@/app/components/atoms/ButtonBack'
import ButtonLink from '@/app/components/atoms/ButtonLink'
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
 *   where they can subscribe.
 *
 * Below the player, every watch page offers two things:
 * - Previous/next video buttons through the course's ordered video list, so a
 *   viewer can walk the course lesson by lesson. Locked videos (subscription
 *   walls, drip-release locks) are skipped, so the buttons always land on a
 *   watchable video.
 * - The "Find your next course" catalog (`fetchSuggestedCourses`): courses
 *   with a payable subscription plan (activation-code-only courses can't be
 *   subscribed to), minus the current course and anything a signed-in viewer
 *   already owns.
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

    // Course playlist (for prev/next) and catalog suggestions — both
    // best-effort: a failure simply hides that part of the page.
    const [playlist, suggestedCourses] = await Promise.all([
      fetchCourseVideos(courseId).catch(() => null),
      fetchSuggestedCourses({ excludeCourseId: courseId, userId }).catch(
        () => [] as Course[],
      ),
    ])
    const { prevVideo, nextVideo } = findVideoNeighbors(
      Array.isArray(playlist) ? playlist : [],
      videoId,
      // Enrolled viewers may still hit drip locks — skip those videos.
      (candidate) => candidate.isLocked !== true,
    )

    return (
      <WatchLayout
        courseId={courseId}
        courseTitle={courseTitle}
        video={video}
        ytVideoId={ytVideoId}
        prevVideo={prevVideo}
        nextVideo={nextVideo}
        suggestedCourses={suggestedCourses}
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

  // The public syllabus drives the prev/next buttons (locked videos — anything
  // behind a subscription wall or a drip lock — are skipped), and the catalog
  // powers the "Find your next course" band below. Both are best-effort.
  const [syllabus, suggestedCourses] = await Promise.all([
    fetchCourseSyllabus(courseId).catch(() => [] as Video[]),
    fetchSuggestedCourses({ excludeCourseId: courseId, userId }).catch(
      () => [] as Course[],
    ),
  ])
  const { prevVideo, nextVideo } = findVideoNeighbors(syllabus, videoId, (candidate) =>
    // Public syllabus is conservative: only an explicit `isLocked: false`
    // marks a video as watchable without a subscription.
    candidate.isLocked === false,
  )

  return (
    <WatchLayout
      courseId={courseId}
      courseTitle={courseTitle}
      video={video}
      ytVideoId={ytVideoId}
      showUnlockCta={!courseIsFree}
      prevVideo={prevVideo}
      nextVideo={nextVideo}
      suggestedCourses={suggestedCourses}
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

/**
 * Find the previous/next watchable videos around `currentId` in an ordered
 * video list. Videos that fail `isWatchable` (subscription walls, drip locks)
 * are skipped, so the buttons always point at a video the viewer can open.
 */
function findVideoNeighbors(
  videos: Video[],
  currentId: string,
  isWatchable: (video: Video) => boolean,
): { prevVideo: Video | null; nextVideo: Video | null } {
  const index = videos.findIndex((video) => video.id === currentId)
  if (index === -1) return { prevVideo: null, nextVideo: null }

  let prevVideo: Video | null = null
  let nextVideo: Video | null = null
  for (let i = index - 1; i >= 0 && prevVideo === null; i -= 1) {
    if (isWatchable(videos[i])) prevVideo = videos[i]
  }
  for (let i = index + 1; i < videos.length && nextVideo === null; i += 1) {
    if (isWatchable(videos[i])) nextVideo = videos[i]
  }
  return { prevVideo, nextVideo }
}

/** Shared shell for both watch flows: back link, heading, player or fallback. */
function WatchLayout({
  courseId,
  courseTitle,
  video,
  ytVideoId,
  showUnlockCta = false,
  prevVideo = null,
  nextVideo = null,
  suggestedCourses = [],
  children,
}: {
  courseId: string
  courseTitle: string
  video: Video
  ytVideoId: string | null
  showUnlockCta?: boolean
  /** Neighbouring watchable videos in the course, for prev/next navigation. */
  prevVideo?: Video | null
  nextVideo?: Video | null
  /** Courses with a payable subscription, offered under "Find your next course". */
  suggestedCourses?: Course[]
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

        {(prevVideo || nextVideo) && (
          <nav
            aria-label="Course videos"
            className="flex w-full items-center justify-between gap-4"
          >
            {prevVideo ? (
              <ButtonLink
                href={`/courses/${courseId}/videos/${prevVideo.id}`}
                variant="secondary"
                size="sm"
                ariaLabel={`Previous video: ${prevVideo.title}`}
                className="gap-2 whitespace-nowrap"
              >
                <span aria-hidden="true">←</span>
                <span>
                  Previous
                  {/* "video" needs ~430px of viewport for both buttons to fit;
                      show it from 480px up for safety margin */}
                  <span className="hidden min-[480px]:inline"> video</span>
                </span>
              </ButtonLink>
            ) : (
              <span />
            )}
            {nextVideo ? (
              <ButtonLink
                href={`/courses/${courseId}/videos/${nextVideo.id}`}
                variant="secondary"
                size="sm"
                ariaLabel={`Next video: ${nextVideo.title}`}
                className="gap-2 whitespace-nowrap"
              >
                <span>
                  Next
                  {/* "video" needs ~380px of viewport for both buttons to fit;
                      show it from 400px up for safety margin */}
                  <span className="hidden min-[400px]:inline"> video</span>
                </span>
                <span aria-hidden="true">→</span>
              </ButtonLink>
            ) : (
              <span />
            )}
          </nav>
        )}

        {showUnlockCta && <VideoUnlockCta courseId={courseId} />}

        <CourseSuggestions courses={suggestedCourses} />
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