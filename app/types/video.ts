export interface Video {
  id: string
  title: string
  url: string
  thumbnail: string
  description?: string | null
  watched: boolean
  progressSecs: number // seconds
  /**
   * True when this video cannot be watched by the current viewer (no active
   * subscription and not a free-course/teaser video). Supplied by the public
   * syllabus endpoint; absent for authenticated fetches, which are gated
   * server-side instead.
   */
  isLocked?: boolean
}