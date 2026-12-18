import HeroCTA from '@/app/components/molecules/HeroCTA'
import ErrorNotification from '@/app/components/molecules/ErrorNotification'
import CardsSection from '@/app/components/templates/CardsSection'
import CourseCatalogCard from '@/app/components/organisms/CourseCatalogCard'
import FreePreviewCard from '@/app/components/organisms/FreePreviewCard'
import { PageHeading, BodyText } from '@/app/components/atoms/text'
import BrandDivider from '@/app/components/atoms/BrandDivider'
import type { Course } from '@/app/types/course'

/**
 * Home, signed out.
 *
 * A compact hero (brand name, tagline, Sign up / Sign in), then — when any
 * course offers free content — a "Watch for free" feature card: a free course
 * (links to its detail page) takes priority, otherwise a paid course's teaser
 * video (links straight to the watch page). The full course catalog from the
 * public GET /courses endpoint follows below; every course is visible to
 * signed-out visitors — each card links to the course detail page, which is
 * the place to subscribe.
 */
export default function HomeSignedOut({
    errorCode,
    courses,
}: {
    errorCode: string | undefined
    courses: Course[]
}) {
    // Prefer a whole free course; fall back to any paid course with a teaser.
    const freeCourse = courses.find((course) => course.isFree)
    const featuredCourse = freeCourse ?? courses.find((course) => course.teaserVideo) ?? null

    return (
        <main className="flex flex-1 flex-col bg-[var(--color-surface)]">
            {/* Compact hero */}
            <section className="flex flex-col items-center gap-6 px-8 py-16 text-center sm:py-20">
                <ErrorNotification error={errorCode} />
                <PageHeading className="text-5xl sm:text-6xl lg:text-7xl">
                    Catherine Idalia
                </PageHeading>
                <BrandDivider />
                <BodyText className="max-w-lg text-lg text-[var(--color-text-muted)]">
                    online dance courses
                </BodyText>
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