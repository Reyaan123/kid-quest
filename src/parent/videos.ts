import type { Video } from '../logic/types'
import { cleanText } from '../logic/sanitize'

export const MAX_VIDEOS = 60

export function titleFromOembed(raw: unknown): string {
  const title = typeof raw === 'object' && raw !== null ? (raw as { title?: unknown }).title : ''
  return cleanText(title, 80) || 'Video'
}

/** Returns the new list, or an error message when the video can't be added. */
export function addVideo(videos: readonly Video[], video: Video): { videos: Video[] } | { error: string } {
  if (videos.some((v) => v.id === video.id)) return { error: 'That video is already on the list.' }
  if (videos.length >= MAX_VIDEOS) return { error: `You can keep up to ${MAX_VIDEOS} videos.` }
  return { videos: [...videos, video] }
}

export function removeVideo(videos: readonly Video[], id: string): Video[] {
  return videos.filter((v) => v.id !== id)
}
