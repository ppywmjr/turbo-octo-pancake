import { fetchAdminVideos } from '@/app/lib/admin'
import { SectionHeading } from '@/app/components/atoms/text'
import VideoLibrary from '@/app/components/organisms/admin/VideoLibrary'

/**
 * Video library (admin): every video in the system with its course
 * membership. `?detached=true` narrows to videos on no course — the "orphan
 * videos" view. `?q=` is a title search. Both are plain GET form params so
 * the page works without client JS; editing happens in a client modal.
 */
export default async function AdminVideosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; detached?: string }>
}) {
  const { q, detached } = await searchParams
  const detachedOnly = detached === 'true'
  const search = q?.trim() || undefined

  const videos = await fetchAdminVideos({ search, detached: detachedOnly })

  return (
    <>
      <SectionHeading>Video library</SectionHeading>
      <VideoLibrary
        videos={videos ?? []}
        query={search ?? ''}
        detachedOnly={detachedOnly}
        loadFailed={videos === null}
      />
    </>
  )
}