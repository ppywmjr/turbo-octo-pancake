/**
 * Extracts the YouTube video id from a watch/share URL (`youtu.be/<id>` or
 * `youtube.com/watch?v=<id>`), or null for anything else — including
 * non-YouTube URLs and malformed input. Callers fall back to a static
 * thumbnail/embed-free rendering when this returns null.
 */
export function getYouTubeVideoId(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.hostname === 'youtu.be') return u.pathname.slice(1)
    if (u.hostname === 'www.youtube.com' || u.hostname === 'youtube.com') {
      return u.searchParams.get('v')
    }
    return null
  } catch {
    return null
  }
}