import CardsSection from '@/app/components/templates/CardsSection'
import ErrorNotification from '@/app/components/molecules/ErrorNotification'
import CenterLayout from '@/app/components/templates/CenterLayout'
import CourseCard from '@/app/components/organisms/CourseCard'
import CourseCatalogCard from '@/app/components/organisms/CourseCatalogCard'
import type { CourseWithProgress } from '@/app/types/course'
import type { Plan } from '@/app/types/plan'

/**
 * Home, signed in.
 *
 * - No courses: a "Browse courses" grid — every course, each linking to its
 *   detail page (the place to subscribe).
 * - With courses: "My Courses" (enrolled, with progress — cards link to the
 *   videos) plus "More courses" (not enrolled — cards link to the detail page).
 */
export default function HomeSignedIn({
    errorCode,
    courses,
    availablePlans,
}: {
    errorCode: string | undefined
    courses: CourseWithProgress[]
    availablePlans: Plan[]
}) {
    // State: Signed in, no active courses - show "Browse courses"
    if (courses.length === 0) {
        return (
            <CenterLayout>
                <ErrorNotification error={errorCode} />
                <CardsSection
                    title="Browse courses"
                    cards={availablePlans.map((plan) => (
                        <CourseCatalogCard key={plan.id} plan={plan} />
                    ))}
                />
            </CenterLayout>
        )
    }

    // State: Signed in with active courses - "My Courses" + "More courses"
    return (
        <CenterLayout>
            <ErrorNotification error={errorCode} />

            {/* Enrolled courses, with progress */}
            <CardsSection
                title="My Courses"
                cards={courses.map(({ course, progress }) => (
                    <CourseCard key={course.id} course={course} progress={progress} />
                ))}
            />

            {/* Courses the user has not enrolled in yet */}
            {availablePlans.length > 0 && (
                <CardsSection
                    title="More courses"
                    cards={availablePlans.map((plan) => (
                        <CourseCatalogCard key={plan.id} plan={plan} />
                    ))}
                />
            )}
        </CenterLayout>
    )
}
