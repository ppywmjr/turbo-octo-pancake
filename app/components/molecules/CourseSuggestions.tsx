import CardsGrid from '@/app/components/templates/CardsGrid'
import CourseCatalogCard from '@/app/components/organisms/CourseCatalogCard'
import { SectionHeading } from '@/app/components/atoms/text'
import type { Course } from '@/app/types/course'

/**
 * The "Find your next course" discovery band — the same purchasable-course
 * cards as the signed-out home catalog. Rendered at the bottom of course
 * detail pages and watch pages; the course list comes from
 * `fetchSuggestedCourses` (payable subscription plans only, minus the
 * current course and anything the viewer owns). Renders nothing when the
 * list is empty, so callers never show an empty heading.
 */
export default function CourseSuggestions({ courses }: { courses: Course[] }) {
  if (courses.length === 0) return null

  return (
    <section className="w-full flex flex-col gap-6">
      <SectionHeading as="h3">Find your next course</SectionHeading>
      <CardsGrid>
        {courses.map((course) => (
          <CourseCatalogCard key={course.id} course={course} />
        ))}
      </CardsGrid>
    </section>
  )
}