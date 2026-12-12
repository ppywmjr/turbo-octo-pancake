import HeroCTA from '@/app/components/molecules/HeroCTA'
import ErrorNotification from '@/app/components/molecules/ErrorNotification'
import CardsSection from '@/app/components/templates/CardsSection'
import CourseCatalogCard from '@/app/components/organisms/CourseCatalogCard'
import { PageHeading, BodyText } from '@/app/components/atoms/text'
import BrandDivider from '@/app/components/atoms/BrandDivider'
import type { Course } from '@/app/types/course'

/**
 * Home, signed out.
 *
 * A compact hero (brand name, tagline, Sign up / Sign in) plus the full course
 * catalog from the public GET /courses endpoint. Every course is visible to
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

            {/* Course catalog */}
            {courses.length > 0 && (
                <section className="flex flex-1 flex-col items-center px-8 pb-16">
                    <div className="w-full max-w-5xl flex flex-col gap-6">
                        <CardsSection
                            title="Courses"
                            cards={courses.map((course) => (
                                <CourseCatalogCard key={course.id} course={course} />
                            ))}
                        />
                    </div>
                </section>
            )}
        </main>
    )
}