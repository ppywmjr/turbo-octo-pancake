import Image from 'next/image'
import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { fetchCourse, fetchCourses } from '@/app/lib/courses'
import { pickCoursePlan, formatPlanPrice, formatBillingInterval, isActivationCodeOnlyPlan } from '@/app/lib/plans'
import { fetchCourseVideos, fetchCourseSyllabus } from '@/app/lib/courseVideos'
import CenterLayout from '@/app/components/templates/CenterLayout'
import ButtonBack from '@/app/components/atoms/ButtonBack'
import CardsGrid from '@/app/components/templates/CardsGrid'
import SubscribeActions from '@/app/components/molecules/SubscribeActions'
import ActivateCodeButton from '@/app/components/molecules/ActivateCodeButton'
import SyllabusList from '@/app/components/organisms/SyllabusList'
import VideoCard from '@/app/components/organisms/VideoCard'
import {
  SectionHeading,
  BodyText,
  PriceText,
  BillingInfo,
} from '@/app/components/atoms/text'
import type { Video } from '@/app/types/video'

/**
 * Course detail page — the place to subscribe to a course. Keyed by *course*
 * id (GET /courses/:id); the course payload carries its commercial info in
 * `plans[]` (active plans linked to the course), so no GET /plans is needed.
 *
 * Every course is visible to everyone (signed out and signed in). The page
 * adapts to the user's state:
 *
 * - Not enrolled (signed out or signed in): price (from the chosen plan — see
 *   pickCoursePlan) + "Have a code?", and a locked syllabus preview (titles
 *   only). Both are hidden when the course has no active plans. Activation-
 *   code-only plans (invite-only, no price) render an explanation instead of
 *   a price — the course can't be purchased right now.
 * - Enrolled (detected via GET /me/courses): a "Videos" grid of video cards
 *   with per-video progress badges, linking to each video's player page. The
 *   purchase actions are hidden, but the activation-code button remains
 *   visible (redeeming a code for an owned plan is a no-op the backend
 *   rejects with a friendly 409).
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

  const plan = pickCoursePlan(course.plans)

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

  return (
    <CenterLayout>
      <ButtonBack href="/">Back to home</ButtonBack>

      <article className="w-full max-w-3xl">
        {/* Course banner */}
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[var(--color-surface)]">
          {course.thumbnail ? (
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

        <div className="mt-6 flex flex-col gap-4">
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

          {/* Enrolled users keep the activation-code path (no purchase UI) */}
          {isEnrolled && userId && (
            <div className="mt-2 flex flex-col gap-3">
              <ActivateCodeButton />
            </div>
          )}

          {/* Syllabus */}
          {isEnrolled ? (
            enrolledVideos && enrolledVideos.length > 0 ? (
              <section className="mt-4 flex flex-col gap-6">
                <SectionHeading as="h3">Videos</SectionHeading>
                <CardsGrid>
                  {enrolledVideos.map((video) => (
                    <VideoCard
                      key={video.id}
                      video={video}
                      cardHref={`/courses/${courseId}/videos/${video.id}`}
                    />
                  ))}
                </CardsGrid>
              </section>
            ) : (
              <BodyText muted className="mt-4">
                No videos found for this course.
              </BodyText>
            )
          ) : syllabus.length > 0 ? (
            <section className="mt-4 flex flex-col gap-4">
              <SectionHeading as="h3">What you&apos;ll learn</SectionHeading>
              <SyllabusList videos={syllabus} courseId={courseId} locked />
            </section>
          ) : null}
        </div>
      </article>
    </CenterLayout>
  )
}