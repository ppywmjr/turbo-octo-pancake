import { Suspense } from 'react'
import { auth } from '@clerk/nextjs/server'
import HomeSignedOut from '@/app/home/HomeSignedOut'
import HomeSignedIn from '@/app/home/HomeSignedIn'
import HomeSkeleton from '@/app/home/HomeSkeleton'
import { fetchCatalog, fetchCourses } from '@/app/lib/courses'
import { fetchCourseProgress, fetchCourseSyllabus } from '@/app/lib/courseVideos'
import type { Course, CourseWithProgress } from '@/app/types/course'

const EMPTY_CATALOG = { courses: [] as Course[], hasMore: false, total: 0, offset: 0, limit: 20 }

export default async function HomeContent({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    const { error } = await searchParams
    const errorCode = typeof error === 'string' ? error : undefined

    const { userId } = await auth()

    // Not signed in — show compact hero + full course catalog (public GET /courses)
    if (!userId) {
        const catalog = await fetchCatalog().catch(() => EMPTY_CATALOG)

        // A free course with a single video can be watched directly — fetch
        // its public syllabus so the featured card can link straight to the
        // watch page. Any failure falls back to the course detail page.
        const freeCourse = catalog.courses.find((course) => course.isFree) ?? null
        const freeCourseVideos = freeCourse
            ? await fetchCourseSyllabus(freeCourse.id).catch(() => null)
            : null

        return (
            <HomeSignedOut
                errorCode={errorCode}
                courses={catalog.courses}
                freeCourseVideos={freeCourseVideos}
            />
        )
    }

    // Signed in — fetch the user's courses (GET /me/courses, the only source of
    // subscription state) plus the public catalog for the "More courses" grid.
    const [myCoursesResult, catalogResult] = await Promise.all([
        fetchCourses().catch(() => EMPTY_CATALOG),
        fetchCatalog().catch(() => EMPTY_CATALOG),
    ])

    const myCourseIds = new Set(myCoursesResult.courses.map((c) => c.id))
    const moreCourses = catalogResult.courses.filter((c) => !myCourseIds.has(c.id))

    // Per-course progress for the "My Courses" cards
    const coursesWithProgress: CourseWithProgress[] = await Promise.all(
        myCoursesResult.courses.map(async (course) => ({
            course,
            progress: await fetchCourseProgress(course.id),
        })),
    )

    return (
        <Suspense fallback={<HomeSkeleton />}>
            <HomeSignedIn
                errorCode={errorCode}
                courses={coursesWithProgress}
                moreCourses={moreCourses}
            />
        </Suspense>
    )
}