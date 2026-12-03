/**
 * Child video lists (PRODUCT P12, 15). The curated library is src/logic/videoLibrary.ts (ids
 * verified against YouTube oEmbed by scripts/verify-videos.mjs, tagged by grade band). New
 * children start with the band's first 8; toddler content is never offered. Pure.
 */
import { LIBRARY as CURATED, type LibraryVideo as CuratedVideo } from '../../logic/videoLibrary'
import { cleanText } from '../../logic/sanitize'
import type { GradeBand, Video } from './model'

export interface LibraryVideo {
  readonly id: string
  readonly title: string
  readonly channel?: string
  readonly category: string
  readonly bands: readonly GradeBand[]
  readonly minutes: number
}

export const LIBRARY: readonly LibraryVideo[] = CURATED as readonly CuratedVideo[]
export const MAX_VIDEOS = 60
export const DEFAULT_COUNT = 8

/** Videos a new child starts with: the first 8 library videos for the band (critique B3). */
export function defaultVideos(band: GradeBand, library: readonly LibraryVideo[] = LIBRARY): Video[] {
  return library
    .filter((v) => v.bands.includes(band))
    .slice(0, DEFAULT_COUNT)
    .map((v) => ({ id: v.id, title: v.title }))
}

/** Library grouped by category in first-seen order, optionally filtered to a band. */
export function libraryGroups(band: GradeBand | null, library: readonly LibraryVideo[] = LIBRARY): { category: string; videos: LibraryVideo[] }[] {
  const groups = new Map<string, LibraryVideo[]>()
  for (const v of library) {
    if (band !== null && !v.bands.includes(band)) continue
    const list = groups.get(v.category) ?? []
    list.push(v)
    groups.set(v.category, list)
  }
  return [...groups.entries()].map(([category, videos]) => ({ category, videos }))
}

/** "Numberblocks · 5 min". */
export const videoMeta = (v: LibraryVideo): string => [v.channel, `${v.minutes} min`].filter(Boolean).join(' · ')

export function titleFromOembed(raw: unknown): string {
  const title = typeof raw === 'object' && raw !== null ? (raw as { title?: unknown }).title : ''
  return cleanText(title, 100) || 'YouTube video'
}

export type AddResult = { readonly videos: Video[] } | { readonly error: string }

/** New video goes first (it shows at the top of "Added"). */
export function addVideo(videos: readonly Video[], video: Video): AddResult {
  if (videos.some((v) => v.id === video.id)) return { error: 'That video is already on the list.' }
  if (videos.length >= MAX_VIDEOS) return { error: `You can keep up to ${MAX_VIDEOS} videos. Remove one to add another.` }
  return { videos: [video, ...videos] }
}

export const removeVideo = (videos: readonly Video[], id: string): Video[] => videos.filter((v) => v.id !== id)

/** Put a removed video back where it was (Undo). */
export function restoreVideo(videos: readonly Video[], video: Video, index: number): Video[] {
  if (videos.some((v) => v.id === video.id)) return [...videos]
  const out = [...videos]
  out.splice(Math.max(0, Math.min(index, out.length)), 0, video)
  return out.slice(0, MAX_VIDEOS)
}

export const bandsText = (bands: readonly GradeBand[]): string => bands.map((b) => (b === 1 ? 'K–1' : b === 2 ? '2–3' : '4–5')).join(', ')
