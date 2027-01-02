import Image from 'next/image'
import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { fetchCourse, fetchCourses, fetchSuggestedCourses } from '@/app/lib/courses'
import { pickCoursePlan, fetchCurrentCoursePlan, formatPlanPrice, formatBillingInterval, isActivationCodeOnlyPlan } from '@/app/lib/plans'
import { fetchCourseVideos, fetchCourseSyllabus } from '@/app/lib/courseVideos'
import { getYouTubeVideoId } from '@/app/lib/youtube'
import YoutubePlayer from '@/app/components/organisms/YoutubePlayer'
import CenterLayout from '@/app/components/templates/CenterLayout'
import ButtonBack from '@/app/components/atoms/ButtonBack'
import CardsGrid from '@/app/components/templates/CardsGrid'
import SubscribeActions from '@/app/components/molecules/SubscribeActions'
import CourseSuggestions from '@/app/components/molecules/CourseSuggestions'
import VideoCard from '@/app/components/organisms/VideoCard'
import {
  SectionHeading,
  BodyText,
  PriceText,
  BillingInfo,
} from '@/app/components/atoms/text'
import type { Video } from '@/app/types/video'
import type { Course } from '@/app/types/course'

/**
 * Course detail page — the place to subscribe to a course. Keyed by *course*
 * id (GET /courses/:id); the course payload carries its commercial info in
 * `plans[]` (active plans linked to the course), so no GET /plans is needed.
 *
 * Every course is visible to everyone (signed out and signed in). The page
 * adapts to the user's state:
 *
 * - Not enrolled (signed out or signed in): price (from the chosen plan — see
 *   pickCoursePlan) + "Have a code?", and a preview grid of the course's videos
 *   driven by the public syllabus `isLocked` flag: free-course videos are
 *   playable (link to the watch page), the rest show a padlock. The teaser
 *   video is never listed — the banner plays it. Both price and grid are hidden when the course has no
 *   active plans. Activation-
 *   code-only plans (invite-only, no price) render an explanation instead of
 *   a price — the course can't be purchased right now.
 * - Enrolled (detected via GET /me/courses): a "Videos" grid of video cards
 *   with per-video progress badges, linking to each video's player page. All
 *   enrolment actions (purchase and activation code) are hidden — the user
 *   already has access.
 *
 * The course banner sits at the very top of the page, directly below the
 * site header: a full-bleed hero on mobile (negative margins cancel
 * CenterLayout's padding), a rounded card centred over the content on
 * sm+ screens. The -mt utility must match CenterLayout's pt utility. When
 * the course has a free sample video (teaserVideo) with a playable YouTube
 * URL, the banner plays that video with the webapp's own player
 * (`YoutubePlayer`, no progress reporting) instead of the static thumbnail.
 */
export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: courseId } = await params

  let course = null
  try {
    course = await fetchCourse(courseId)
  } catch {
    course = null
  }
  if (!course) {
    redirect('/?error=course_not_found')
  }

  // Prefer the backend's date-window-aware selection (drip courses sell
  // same-priced early/late plans and switch between them by date); fall back
  // to the static cheapest-plan rule when the endpoint is unavailable.
  let plan = pickCoursePlan(course.plans)
  try {
    const current = await fetchCurrentCoursePlan(courseId)
    if (current) plan = current
  } catch {
    // Keep the fallback plan
  }

  const { userId } = await auth()

  let isEnrolled = false
  if (userId) {
    try {
      const { courses } = await fetchCourses()
      isEnrolled = courses.some((c) => c.id === courseId)
    } catch {
      // If we can't fetch the user's courses, treat them as not enrolled
    }
  }

  let enrolledVideos: Video[] | null = null
  let syllabus: Video[] = []

  if (isEnrolled) {
    try {
      enrolledVideos = await fetchCourseVideos(courseId)
    } catch {
      enrolledVideos = null
    }
  } else {
    try {
      syllabus = await fetchCourseSyllabus(courseId)
    } catch {
      syllabus = []
    }
  }

  const activationCodeOnly = plan !== null && isActivationCodeOnlyPlan(plan)
  const canPurchase = plan !== null && !plan.isFree && !activationCodeOnly

  // The free sample video replaces the hero image when it has a playable
  // YouTube URL; anything else falls back to the thumbnail.
  const teaser = course.teaserVideo
  const teaserVideoId = teaser ? getYouTubeVideoId(teaser.url) : null

  // The teaser is never listed in the preview grid — the banner above plays
  // it (or falls back to the thumbnail when its URL isn't playable).
  const learnVideos = syllabus.filter((video) => video.id !== course.teaserVideo?.id)

  // "Find your next course" band at the bottom of the page: payable courses
  // minus this one and anything the viewer owns. Best-effort — a catalog
  // failure simply hides the band.
  let suggestedCourses: Course[] = []
  try {
    suggestedCourses = await fetchSuggestedCourses({
      excludeCourseId: courseId,
      userId,
    })
  } catch {
    suggestedCourses = []
  }

  return (
    <CenterLayout>
      {/* Course banner — full-bleed hero on mobile (negative margins cancel
          CenterLayout's pt-4/px-8 padding), rounded card on sm+ */}
      <div className="relative -mx-8 -mt-4 aspect-video w-[calc(100%+4rem)] overflow-hidden bg-[var(--color-surface)] sm:mx-auto sm:mt-0 sm:w-full sm:max-w-3xl sm:rounded-2xl">
        {teaser && teaserVideoId ? (
          <YoutubePlayer
            videoId={teaser.id}
            ytVideoId={teaserVideoId}
            title={teaser.title}
            courseId={courseId}
            trackProgress={false}
          />
        ) : course.thumbnail ? (
          <Image
            src={course.thumbnail}
            alt={course.title}
            fill
            className="object-cover"
            unoptimized
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <span className="text-[var(--color-text-muted)] text-6xl select-none">🎓</span>
          </div>
        )}
      </div>

      {/* On sm+ the back link sits above the banner; on mobile it stays below
          (order only applies inside CenterLayout's flex column). */}
      <div className="sm:order-[-1]">
        <ButtonBack href="/">Back to all courses</ButtonBack>
      </div>

      <article className="w-full max-w-3xl mx-auto">
        <div className="flex flex-col gap-4">
          <SectionHeading>{course.title}</SectionHeading>
          {course.description && <BodyText>{course.description}</BodyText>}

          {!isEnrolled && plan && (
            <>
              {activationCodeOnly ? (
                <div className="flex flex-col gap-2 rounded-xl bg-[var(--color-surface)] px-5 py-4">
                  <PriceText size="large">Invite only</PriceText>
                  <BodyText muted>
                    This course can&apos;t be purchased right now. It&apos;s available by
                    invitation — enter the activation code you were given to unlock it.
                  </BodyText>
                </div>
              ) : (
                <div className="rounded-xl bg-[var(--color-surface)] px-5 py-4">
                  <PriceText size="large">{formatPlanPrice(plan)}</PriceText>
                  {plan.billingInterval && !plan.isFree && (
                    <BillingInfo>
                      Billed per {formatBillingInterval(plan.billingInterval)}
                    </BillingInfo>
                  )}
                </div>
              )}
              <SubscribeActions
                planId={plan.id}
                isSignedIn={Boolean(userId)}
                canPurchase={canPurchase}
              />
            </>
          )}

          {/* Syllabus */}
          {isEnrolled ? (
            enrolledVideos && enrolledVideos.length > 0 ? (
              <section className="mt-4 flex flex-col gap-6">
                <SectionHeading as="h3">Videos</SectionHeading>
                <CardsGrid>
                  {enrolledVideos.map((video) =>
                    // Daily-drip courses lock not-yet-released videos even for
                    // enrolled buyers — render the padlock card with its
                    // unlock date instead of linking to the player.
                    video.isLocked ? (
                      <VideoCard
                        key={video.id}
                        video={video}
                        locked
                        lockedThumbnail={course.thumbnail}
                      />
                    ) : (
                      <VideoCard
                        key={video.id}
                        video={video}
                        cardHref={`/courses/${courseId}/videos/${video.id}`}
                      />
                    ),
                  )}
                </CardsGrid>
              </section>
            ) : (
              <BodyText muted className="mt-4">
                No videos found for this course.
              </BodyText>
            )
          ) : learnVideos.length > 0 ? (
            <section className="mt-4 flex flex-col gap-6">
              <SectionHeading as="h3">What you&apos;ll learn</SectionHeading>
              {learnVideos.some((video) => video.isLocked === false) && (
                <BodyText muted>
                  {course.isFree
                    ? 'This course is free — every lesson is open to watch.'
                    : 'Watch the free preview below, then subscribe to unlock the rest of the course.'}
                </BodyText>
              )}
              <CardsGrid>
                {learnVideos.map((video) =>
                  // Only an explicit `isLocked: false` unlocks a card; anything
                  // else (locked, or a missing flag) renders the padlock.
                  video.isLocked === false ? (
                    <VideoCard
                      key={video.id}
                      video={video}
                      cardHref={`/courses/${courseId}/videos/${video.id}`}
                    />
                  ) : (
                    <VideoCard
                      key={video.id}
                      video={video}
                      locked
                      lockedThumbnail={course.thumbnail}
                    />
                  ),
                )}
              </CardsGrid>
            </section>
          ) : null}
        </div>
      </article>

      {/* Discovery band — payable courses the viewer doesn't own yet. */}
      <CourseSuggestions courses={suggestedCourses} />
    </CenterLayout>
  )
}