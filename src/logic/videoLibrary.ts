/**
 * Curated video library (PRODUCT 15). Evergreen, educational videos from long-standing children's
 * channels, tagged by grade band (1 = K–1, 2 = grades 2–3, 3 = grades 4–5). No nursery rhymes,
 * no toddler channels, no toy or merch channels.
 *
 * Every id was found on the channel's public YouTube pages (never typed from memory) and checked
 * with YouTube oEmbed: it exists, can be embedded, and `author_name` is the channel named here.
 * `scripts/verify-videos.mjs` re-checks every entry (oEmbed 200, same channel, the title's words
 * appear in the real title) and exits non-zero on any failure. Run it after editing this file.
 *
 * Keep entries one per line: the verify script reads this file as text.
 */
import type { Band } from './bank/select'
import type { Video } from './types'

export type VideoCategory = 'Science' | 'Nature & animals' | 'Math' | 'Stories & reading' | 'Art & making' | 'How things work'

export interface LibraryVideo {
  readonly id: string
  /** Short title shown on the tile; every word of it appears in the real YouTube title. */
  readonly title: string
  /** YouTube channel name exactly as oEmbed reports it (`author_name`). */
  readonly channel: string
  readonly category: VideoCategory
  readonly bands: readonly Band[]
  /** Rounded length in minutes. */
  readonly minutes: number
}

const v = (id: string, title: string, channel: string, category: VideoCategory, bands: readonly Band[], minutes: number): LibraryVideo => ({
  id,
  title,
  channel,
  category,
  bands,
  minutes,
})

/** Order matters: the first 8 videos for each band are that band's defaults (see `defaultVideos`). */
export const LIBRARY: readonly LibraryVideo[] = [
  // K–1 defaults
  v('jVeYnCehEFE', 'Numberblocks: One', 'Numberblocks', 'Math', [1], 5),
  v('-FcJYS-TAZE', 'Alphablocks: Cat', 'Alphablocks', 'Stories & reading', [1], 5),
  v('7j0OY3236jw', 'Harry the Dirty Dog', 'StorylineOnline', 'Stories & reading', [1], 5),
  v('tkFPyue5X3Q', 'How Does A Seed Become A Plant?', 'SciShow Kids', 'Nature & animals', [1], 4),
  v('s236Q1nuWXg', 'Fun with Magnets!', 'SciShow Kids', 'Science', [1], 5),
  v('J4KCCwd2wF4', 'How To Draw A Funny Cartoon Owl', 'Art for Kids Hub', 'Art & making', [1], 5),
  v('tSAKzVP2IGk', 'Wild Kratts: Stuck on Sharks', 'PBS KIDS', 'Nature & animals', [1], 27),
  v('ZHAqT4hXnMw', 'We are the Planets: StoryBots', 'Netflix Jr.', 'Science', [1], 2),
  // grades 2–3 defaults
  v('gzFbUZ8VjEg', 'Equal Groups Multiplication Song', 'Numberock', 'Math', [2], 3),
  v('362JVVvgYPE', 'Fractions! Mini Math Movies', 'Scratch Garden', 'Math', [2], 7),
  v('2qiHu6rrGvI', 'Sophie’s Masterpiece', 'StorylineOnline', 'Stories & reading', [2], 7),
  v('R0K7VKkksyc', 'Where Does Water Come From?', 'SciShow Kids', 'Science', [2], 4),
  v('tNs1gqkYerg', 'Be a Rock Detective!', 'SciShow Kids', 'Science', [2], 4),
  v('5XpyVz5Bb7c', 'Wild Kratts: Outfoxed', 'PBS KIDS', 'Nature & animals', [2], 27),
  v('wsDQNYAOitU', 'How To Draw An Owl', 'Art for Kids Hub', 'Art & making', [2], 9),
  v('cGi4PugN4qY', 'How Does Water Get to Your House?', 'SciShow Kids', 'How things work', [2], 4),
  // grades 4–5 defaults
  v('YbAWny7FV3w', 'Weather vs. Climate', 'Crash Course Kids', 'Science', [3], 5),
  v('OfMExgr_vzY', 'What is a Black Hole?', 'NASA Space Place', 'Science', [3], 3),
  v('Vtb3I8Vzlfg', 'Food Webs', 'Crash Course Kids', 'Nature & animals', [3], 4),
  v('H6syI3xiBBg', 'How to defeat a dragon with math', 'TED-Ed', 'Math', [3], 4),
  v('5juto2ze8Lg', 'Adding and Subtracting Fractions', 'mathantics', 'Math', [3], 4),
  v('QfyiTacKrSA', 'Biography of William Shakespeare for Kids', 'Free School', 'Stories & reading', [3], 5),
  v('UEuw2G5usMA', 'How To Fold An Origami Dragon', 'Art for Kids Hub', 'Art & making', [3], 16),
  v('nsnyl8llfH4', 'Egg Drop project ideas using science', 'Mark Rober', 'How things work', [3], 10),
  // more K–1
  v('ZNNUo-uQYwQ', 'Numberblocks: Ten', 'Numberblocks', 'Math', [1], 5),
  v('RGpQcce_fMg', 'I Can Count to Twenty', 'Numberblocks', 'Math', [1], 5),
  v('JMbRCt8MAgQ', 'What Makes A Shape, A Shape?', 'Numberblocks', 'Math', [1], 3),
  v('jbqrO5oLrY8', 'Alphablocks: Man', 'Alphablocks', 'Stories & reading', [1], 5),
  v('9m1Ui-3Nt_4', 'The Rooster Who Would Not Be Quiet!', 'StorylineOnline', 'Stories & reading', [1], 9),
  v('EZ2h6W4YVz0', 'How To Draw A Dinosaur With Shapes', 'Art for Kids Hub', 'Art & making', [1], 8),
  v('tF9-jLZNM10', 'How to Feel Your Heart Beat', 'SciShow Kids', 'Science', [1], 4),
  // K–1 and grades 2–3
  v('ASqztaA0j5A', 'Numberblocks: Count in 2s', 'Numberblocks', 'Math', [1, 2], 6),
  v('VLRIvyWUzxs', 'Stellaluna', 'StorylineOnline', 'Stories & reading', [1, 2], 11),
  v('Cm9ZkYTnCNE', 'How to Make a Rainbow', 'SciShow Kids', 'Science', [1, 2], 3),
  v('VLpSxHwfU04', 'How Airplanes Fly!', 'SciShow Kids', 'How things work', [1, 2], 5),
  v('Xk4-6II8l5Q', 'Why Do Leaves Change Colors in the Fall?', 'SciShow Kids', 'Nature & animals', [1, 2], 3),
  // more grades 2–3
  v('UJY1_fzzM6Y', 'Skip Counting by 4 Song', 'Numberock', 'Math', [2], 4),
  v('ncORPosDrjI', 'The Water Cycle: Dr. Binocs', 'Peekaboo Kidz', 'Science', [2], 3),
  v('OiiQ0wGI004', 'How To Fold Paper Claws', 'Art for Kids Hub', 'Art & making', [2], 7),
  v('tk9iUjMEnaY', 'What Are Simple Machines?', 'Peekaboo Kidz', 'How things work', [2], 6),
  // grades 2–3 and 4–5
  v('a9K-sAKdk2Y', 'The Empty Pot', 'StorylineOnline', 'Stories & reading', [2, 3], 8),
  v('MuKs9o1s8h8', 'Fabulous Food Chains', 'Crash Course Kids', 'Nature & animals', [2, 3], 3),
  v('qv8TANh8djI', 'Vincent van Gogh for Children', 'Free School', 'Art & making', [2, 3], 4),
  // more grades 4–5
  v('l64YwNl1wr0', 'Earth’s Rotation & Revolution', 'Crash Course Kids', 'Science', [3], 4),
  v('RT4OO0TFLHw', 'The Solar System’s Formation', 'NASA Space Place', 'Science', [3], 3),
  v('R-Iak3Wvh9c', 'Weathering and Erosion', 'Crash Course Kids', 'Science', [3], 4),
  v('hFZFjoX2cGg', 'Backyard Squirrel Maze', 'Mark Rober', 'How things work', [3], 22),
  v('fxJWin195kU', 'The Engineering Process', 'Crash Course Kids', 'How things work', [3], 5),
  v('9dYXfZZsbzc', 'Long Multiplication Song', 'Numberock', 'Math', [3], 3),
  v('Mst8iZjIpFE', 'Fractions and Decimals', 'mathantics', 'Math', [3], 9),
  v('ah5g2M14oUM', 'Biography of Claude Monet', 'Free School', 'Art & making', [3], 5),
  v('JtMXImftPeA', 'How To Draw A Realistic Owl', 'Art for Kids Hub', 'Art & making', [3], 8),
]

export const DEFAULT_VIDEO_COUNT = 8

/** The videos a new child starts with: the first 8 library videos for the band. */
export function defaultVideos(band: Band): Video[] {
  return LIBRARY.filter((x) => x.bands.includes(band))
    .slice(0, DEFAULT_VIDEO_COUNT)
    .map((x) => ({ id: x.id, title: x.title }))
}

/**
 * Titles and channels that must never be offered to 6- to 10-year-olds (toddler songs and
 * nursery rhymes). Checked by the library tests against everything in src/logic.
 */
export const TODDLER_BLOCKLIST: readonly RegExp[] = [
  /baby shark/i,
  /pinkfong/i,
  /cocomelon/i,
  /nursery/i,
  /little baby bum/i,
  /super simple songs/i,
  /five little (ducks|monkeys)/i,
  /wheels on the bus/i,
  /hungry caterpillar/i,
  /phonics song/i,
  /blippi/i,
  /ryan'?s world/i,
]
