import Image from 'next/image'
import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { fetchPlanById, formatPlanPrice, formatBillingInterval } from '@/app/lib/plans'
import { fetchCourses } from '@/app/lib/courses'
import { fetchCourseVideos, fetchCourseSyllabus } from '@/app/lib/courseVideos'
import CenterLayout from '@/app/components/templates/CenterLayout'
import ButtonBack from '@/app/components/atoms/ButtonBack'
import ButtonLink from '@/app/components/atoms/ButtonLink'
import SubscribeActions from '@/app/components/molecules/SubscribeActions'
import SyllabusList from '@/app/components/organisms/SyllabusList'
import {
  PageLabel,
  SectionHeading,
  BodyText,
  PriceText,
  BillingInfo,
} from '@/app/components/atoms/text'
import type { Video } from '@/app/types/video'

/**
 * Course detail page — the place to subscribe to a course.
 *
 * Every course is visible to everyone (signed out and signed in). The page
 * adapts to the user's state:
 *
 * - Not enrolled (signed out or signed in): price + "Proceed to payment" +
 *   "Activate code", and a locked syllabus preview (titles only).
 * - Enrolled: "Continue" (next unwatched video) + "View all videos", and the
 *   full syllabus with per-video progress.
 */
export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: planId } = await params

  const plan = await fetchPlanById(planId)
  if (!plan) {
    redirect('/?error=plan_not_found')
  }

  const { userId } = await auth()

  let isEnrolled = false
  if (userId) {
    try {
      const { courses } = await fetchCourses()
      isEnrolled = courses.some((c) => c.id === planId)
    } catch {
      // If we can't fetch the user's courses, treat them as not enrolled
    }
  }

  let enrolledVideos: Video[] | null = null
  let syllabus: Video[] = []

  if (isEnrolled) {
    try {
      enrolledVideos = await fetchCourseVideos(planId)
    } catch {
      enrolledVideos = null
    }
  } else {
    try {
      syllabus = await fetchCourseSyllabus(planId)
    } catch {
      syllabus = []
    }
  }

  const nextVideo = enrolledVideos?.find((v) => !v.watched) ?? enrolledVideos?.[0] ?? null

  return (
    <CenterLayout>
      <ButtonBack href="/">Back to home</ButtonBack>

      <article className="w-full max-w-3xl">
        {/* Course banner */}
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[var(--color-surface)]">
          {plan.thumbnail ? (
            <Image
              src={plan.thumbnail}
              alt={plan.name}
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
          <PageLabel>Course</PageLabel>
          <SectionHeading>{plan.name}</SectionHeading>
          {plan.description && <BodyText>{plan.description}</BodyText>}

          {isEnrolled ? (
            <div className="flex flex-col gap-3">
              {nextVideo && (
                <ButtonLink
                  href={`/courses/${planId}/videos/${nextVideo.id}`}
                  variant="primary"
                >
                  Continue
                </ButtonLink>
              )}
              <ButtonLink href={`/courses/${planId}/videos`} variant="secondary">
                View all videos
              </ButtonLink>
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-[var(--color-surface)] px-5 py-4">
                <PriceText size="large">{formatPlanPrice(plan)}</PriceText>
                {plan.billingInterval && !plan.isFree && (
                  <BillingInfo>
                    Billed per {formatBillingInterval(plan.billingInterval)}
                  </BillingInfo>
                )}
              </div>
              <SubscribeActions planId={planId} isSignedIn={Boolean(userId)} />
            </>
          )}

          {/* Syllabus */}
          {isEnrolled ? (
            enrolledVideos && enrolledVideos.length > 0 ? (
              <section className="mt-4 flex flex-col gap-4">
                <SectionHeading as="h3">What you&apos;ll learn</SectionHeading>
                <SyllabusList videos={enrolledVideos} courseId={planId} />
              </section>
            ) : (
              <BodyText muted className="mt-4">
                No videos found for this course.
              </BodyText>
            )
          ) : syllabus.length > 0 ? (
            <section className="mt-4 flex flex-col gap-4">
              <SectionHeading as="h3">What you&apos;ll learn</SectionHeading>
              <SyllabusList videos={syllabus} courseId={planId} locked />
            </section>
          ) : null}
        </div>
      </article>
    </CenterLayout>
  )
}
