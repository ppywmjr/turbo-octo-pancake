import { describe, it, expect } from 'vitest'
import { getYouTubeVideoId } from '@/app/lib/youtube'

describe('getYouTubeVideoId', () => {
  it('extracts the id from a youtu.be link', () => {
    expect(getYouTubeVideoId('https://youtu.be/abc123')).toBe('abc123')
  })

  it('extracts the id from a youtube.com watch link', () => {
    expect(getYouTubeVideoId('https://www.youtube.com/watch?v=abc123')).toBe('abc123')
    expect(getYouTubeVideoId('https://youtube.com/watch?v=abc123&t=42')).toBe('abc123')
  })

  it('returns null for non-YouTube hosts', () => {
    expect(getYouTubeVideoId('https://vimeo.com/abc123')).toBeNull()
    // …even when the URL carries a ?v= parameter: the host check must hold.
    expect(getYouTubeVideoId('https://example.com/watch?v=abc123')).toBeNull()
  })

  it('returns null for YouTube URLs without a video id', () => {
    expect(getYouTubeVideoId('https://www.youtube.com/embed/abc123')).toBeNull()
    expect(getYouTubeVideoId('https://www.youtube.com/')).toBeNull()
  })

  it('returns null for malformed URLs', () => {
    expect(getYouTubeVideoId('not a url')).toBeNull()
    expect(getYouTubeVideoId('')).toBeNull()
  })
})