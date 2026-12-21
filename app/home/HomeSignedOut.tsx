import HomeHero from '@/app/components/templates/HomeHero'
import ErrorNotification from '@/app/components/molecules/ErrorNotification'
import CardsSection from '@/app/components/templates/CardsSection'
import CourseCatalogCard from '@/app/components/organisms/CourseCatalogCard'
import FreePreviewCard from '@/app/components/organisms/FreePreviewCard'
import type { Course } from '@/app/types/course'
import type { Video } from '@/app/types/video'

/**
 * Home, signed out — three compact bands:
 *
 * 1. A cinematic hero (`HomeHero`): video backdrop, value proposition and a
 *    single "Browse courses" action anchored to the catalog below. Sign-up
 *    happens on course detail pages, so the hero only offers sign-in.
 * 2. The free lesson: when any course offers free content — a free course
 *    takes priority, otherwise a paid course's teaser video — one wide
 *    feature card (`FreePreviewCard`, the whole card is the link). A free
 *    course with exactly one video links straight to its watch page.
 * 3. The course catalog from the public GET /courses endpoint, anchored
 *    as id="courses" — minus the featured course, which the feature above
 *    already presents (hidden entirely when nothing else remains). Every
 *    course is otherwise visible to signed-out visitors — each card links
 *    to the course detail page, which is the place to subscribe.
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

    // The featured course is already presented by the "Watch for free" band,
    // so it is left out of the catalog below — the catalog shows everything
    // else. When nothing else remains, the catalog (and its #courses anchor)
    // is hidden rather than rendered empty.
    const catalogCourses = courses.filter((course) => course.id !== featuredCourse?.id)

    return (
        <main className="flex flex-1 flex-col bg-[var(--color-surface)]">
            {/* 1. Cinematic hero */}
            <HomeHero />

            {/* Auth error feedback (e.g. ?error=unauthorized after Clerk) */}
            {errorCode !== undefined && (
                <div className="flex justify-center px-6 pt-6 sm:px-8">
                    <ErrorNotification error={errorCode} />
                </div>
            )}

            {/* 2. Free lesson feature — no heading; the section's aria-label
                   keeps the landmark meaningful for screen readers. */}
            {featuredCourse && (
                <section
                    aria-label="Watch for free"
                    className="flex justify-center px-6 pt-6 sm:px-8"
                >
                    <div className="w-full max-w-[44rem]">
                        <FreePreviewCard
                            course={featuredCourse}
                            firstVideoId={singleVideoId}
                        />
                    </div>
                </section>
            )}

            {/* 3. Course catalog — anchored as the hero's "Browse courses" target */}
            {catalogCourses.length > 0 && (
                <section
                    id="courses"
                    className="flex flex-1 flex-col items-center px-6 pt-6 pb-16 sm:px-8"
                >
                    <div className="w-full max-w-5xl">
                        <CardsSection
                            title="Courses"
                            cards={catalogCourses.map((course) => (
                                <CourseCatalogCard key={course.id} course={course} />
                            ))}
                        />
                    </div>
                </section>
            )}
        </main>
    )
}