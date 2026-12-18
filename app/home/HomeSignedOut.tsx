import HeroCTA from '@/app/components/molecules/HeroCTA'
import ErrorNotification from '@/app/components/molecules/ErrorNotification'
import CardsSection from '@/app/components/templates/CardsSection'
import CourseCatalogCard from '@/app/components/organisms/CourseCatalogCard'
import FreePreviewCard from '@/app/components/organisms/FreePreviewCard'
import type { Course } from '@/app/types/course'
import type { Video } from '@/app/types/video'

/**
 * Home, signed out.
 *
 * A compact CTA band (Sign up / Sign in), then — when any course
 * offers free content — a "Watch for free" feature card: a free course
 * (links to its detail page) takes priority, otherwise a paid course's teaser
 * video (links straight to the watch page). The full course catalog from the
 * public GET /courses endpoint follows below; every course is visible to
 * signed-out visitors — each card links to the course detail page, which is
 * the place to subscribe.
 */
export default function HomeSignedOut({
    errorCode,
    courses,
    freeCourseVideos,
}: {
    errorCode: string | undefined
    courses: Course[]
    /**
     * The syllabus (video list) of the catalog's first free course, or null
     * when unavailable. A free course with exactly one video links straight
     * to its watch page from the featured card.
     */
    freeCourseVideos?: Video[] | null
}) {
    // Prefer a whole free course; fall back to any paid course with a teaser.
    const freeCourse = courses.find((course) => course.isFree)
    const featuredCourse = freeCourse ?? courses.find((course) => course.teaserVideo) ?? null
    // featuredCourse.isFree can only be true for `freeCourse` (selection
    // order above), so freeCourseVideos always describes the featured course.
    const singleVideoId =
        featuredCourse?.isFree && freeCourseVideos?.length === 1
            ? freeCourseVideos[0].id
            : null

    return (
        <main className="flex flex-1 flex-col bg-[var(--color-surface)]">
            {/* Compact CTA band */}
            <section className="flex flex-col items-center gap-6 px-8 py-4 text-center">
                <ErrorNotification error={errorCode} />
                <HeroCTA />
            </section>

            {/* Free feature + course catalog */}
            {(featuredCourse !== null || courses.length > 0) && (
                <section className="flex flex-1 flex-col items-center px-8 pb-16">
                    <div className="w-full max-w-5xl flex flex-col gap-12">
                        {featuredCourse && (
                            <CardsSection
                                title="Watch for free"
                                cards={[
                                    <FreePreviewCard
                                        key={featuredCourse.id}
                                        course={featuredCourse}
                                        firstVideoId={singleVideoId}
                                    />,
                                ]}
                            />
                        )}
                        {courses.length > 0 && (
                            <CardsSection
                                title="Courses"
                                cards={courses.map((course) => (
                                    <CourseCatalogCard key={course.id} course={course} />
                                ))}
                            />
                        )}
                    </div>
                </section>
            )}
        </main>
    )
}