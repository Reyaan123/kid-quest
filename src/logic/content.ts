import type { Video } from './types'
import { defaultVideos } from './videoLibrary'

/**
 * Fallback list used only when stored data has no video list at all (legacy saves, no band known).
 * Derived from the curated library: the grades 2–3 defaults. New children get band defaults from
 * `defaultVideos(band)` in videoLibrary.ts when the parent app creates them.
 */
export const STARTER_VIDEOS: readonly Video[] = defaultVideos(2)
