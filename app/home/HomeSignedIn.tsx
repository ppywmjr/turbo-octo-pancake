import CardsSection from '@/app/components/templates/CardsSection'
import ErrorNotification from '@/app/components/molecules/ErrorNotification'
import CenterLayout from '@/app/components/templates/CenterLayout'
import CourseCard from '@/app/components/organisms/CourseCard'
import CourseCatalogCard from '@/app/components/organisms/CourseCatalogCard'
import type { Course, CourseWithProgress } from '@/app/types/course'

/**
 * Home, signed in.
 *
 * Subscription state comes solely from GET /me/courses (the enrolled list):
 * - No courses: a "Browse courses" grid — the public catalog minus nothing,
 *   each card linking to its detail page (the place to subscribe).
 * - With courses: "My Courses" (enrolled, with progress) plus "More courses"
 *   (catalog courses the user is not enrolled in) — all cards link to the
 *   course detail page, which lists the videos for enrolled courses.
 *   Enrolment is matched by course id.
 */
export default function HomeSignedIn({
    errorCode,
    courses,
    moreCourses,
}: {
    errorCode: string | undefined
    courses: CourseWithProgress[]
    moreCourses: Course[]
}) {
    // State: Signed in, no active courses - show "Browse courses"
    if (courses.length === 0) {
        return (
            <CenterLayout>
                <ErrorNotification error={errorCode} />
                <CardsSection
                    title="Browse courses"
                    cards={moreCourses.map((course) => (
                        <CourseCatalogCard key={course.id} course={course} />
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
            {moreCourses.length > 0 && (
                <CardsSection
                    title="More courses"
                    cards={moreCourses.map((course) => (
                        <CourseCatalogCard key={course.id} course={course} />
                    ))}
                />
            )}
        </CenterLayout>
    )
}