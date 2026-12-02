/**
 * Sample practice items for the seeded history: realistic prompts, answers and the typical wrong answer for
 * each skill id in PRODUCT.md 14.2. Text only, never `<` or `>` (quest detail rule 8.5).
 */
import type { Rng } from './ids'
import type { DetailEntry } from './types'

export interface Item {
  readonly q: string
  readonly c: string
  readonly wrong: string
}

const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1))
const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)]

type Maker = (rng: Rng, words: readonly string[]) => Item

function twoDigitAdd(rng: Rng, regroup: boolean): Item {
  for (;;) {
    const a = int(rng, 12, 68)
    const b = int(rng, 11, 29)
    if ((a % 10) + (b % 10) >= 10 !== regroup || a + b > 99) continue
    const sum = a + b
    return { q: `${a} + ${b} = ?`, c: String(sum), wrong: String(regroup ? sum - 10 : sum + 10) }
  }
}

function twoDigitSub(rng: Rng, regroup: boolean): Item {
  for (;;) {
    const a = int(rng, 31, 95)
    const b = int(rng, 12, a - 10)
    if ((a % 10) < (b % 10) !== regroup) continue
    const diff = a - b
    // The classic regrouping slip: subtract the smaller ones digit from the larger.
    const slip = (Math.floor(a / 10) - Math.floor(b / 10)) * 10 + Math.abs((a % 10) - (b % 10))
    return { q: `${a} - ${b} = ?`, c: String(diff), wrong: String(regroup ? slip : diff + 1) }
  }
}

const SPELL_2 = [
  ['because', 'becuase'], ['friend', 'freind'], ['people', 'peeple'], ['answer', 'anser'], ['enough', 'enuff'],
  ['different', 'diffrent'], ['beautiful', 'beutiful'], ['laugh', 'laff'], ['caught', 'cought'], ['until', 'untill'],
] as const
const PLURALS = [['mouse', 'mice', 'mouses'], ['child', 'children', 'childs'], ['leaf', 'leaves', 'leafs'], ['tooth', 'teeth', 'tooths'], ['box', 'boxes', 'boxs']] as const
const HOMOPHONES = [
  ['We went to ___ house after school. (their, there)', 'their', 'there'],
  ['I can ___ the waves from here. (hear, here)', 'hear', 'here'],
  ['She ate ___ cookies. (two, too)', 'two', 'too'],
  ['The wind ___ the door shut. (blew, blue)', 'blew', 'blue'],
] as const
const RHYMES = [['cat', 'hat', 'cup'], ['sun', 'fun', 'sit'], ['bed', 'red', 'bad'], ['pig', 'wig', 'pin'], ['cake', 'lake', 'cape']] as const
const SIGHT = [['the', 'teh'], ['and', 'adn'], ['you', 'yuo'], ['play', 'pley'], ['said', 'siad'], ['come', 'coem']] as const

const READ_DETAIL = [
  ['What did Sam find under the bed?', 'A blue sock', 'A red ball'],
  ['Where did the fox hide its food?', 'Under a log', 'In a tree'],
  ['What colour was Lily’s kite?', 'Yellow', 'Green'],
  ['How many eggs were in the nest?', 'Three', 'Five'],
] as const
const READ_INFER = [
  ['Ben grabbed his umbrella. What was the weather like?', 'Rainy', 'Sunny'],
  ['Mia yawned and rubbed her eyes. How did she feel?', 'Sleepy', 'Angry'],
  ['The dog ran to the door and wagged its tail. Who was outside?', 'Someone it knew', 'A stranger'],
] as const
const READ_SEQUENCE = [
  ['What did Jo do first?', 'Put on her boots', 'Jumped in the puddle'],
  ['What happened after the seed was planted?', 'It sprouted', 'It was picked'],
] as const
const READ_FEEL = [
  ['How did Mia feel when her kite flew away?', 'Sad', 'Happy'],
  ['How did Tom feel when he won the race?', 'Proud', 'Scared'],
] as const
const PATTERNS = [
  ['What comes next? circle, square, circle, square, ...', 'circle', 'triangle'],
  ['What comes next? red, red, blue, red, red, ...', 'blue', 'red'],
  ['What comes next? big star, small star, big star, ...', 'small star', 'big star'],
] as const
const ODD_ONE = [
  ['Which one does not belong? apple, banana, carrot, grape', 'carrot', 'grape'],
  ['Which one does not belong? dog, cat, chair, horse', 'chair', 'horse'],
  ['Which one does not belong? 4, 8, 12, 15', '15', '12'],
] as const

const fromList = (list: readonly (readonly [string, string, string])[]): Maker => (rng) => {
  const [q, c, wrong] = pick(rng, list)
  return { q, c, wrong }
}

const MAKERS: Record<string, Maker> = {
  'math.add100': (rng) => twoDigitAdd(rng, false),
  'math.add100r': (rng) => twoDigitAdd(rng, true),
  'math.sub100': (rng) => twoDigitSub(rng, false),
  'math.sub100r': (rng) => twoDigitSub(rng, true),
  'math.place': (rng) => {
    const d = int(rng, 2, 9)
    const n = int(rng, 1, 9) * 100 + d * 10 + int(rng, 0, 9)
    return { q: `What is the value of the ${d} in ${n}?`, c: String(d * 10), wrong: String(d) }
  },
  'math.mult5': (rng) => {
    const a = pick(rng, [2, 5, 10])
    const b = int(rng, 2, 10)
    return { q: `${a} × ${b} = ?`, c: String(a * b), wrong: String(a * b + a) }
  },
  'math.add10': (rng) => {
    const a = int(rng, 1, 6)
    const b = int(rng, 1, 10 - a)
    return { q: `${a} + ${b} = ?`, c: String(a + b), wrong: String(a + b + 1) }
  },
  'math.sub10': (rng) => {
    const a = int(rng, 4, 10)
    const b = int(rng, 1, a - 1)
    return { q: `${a} - ${b} = ?`, c: String(a - b), wrong: String(a - b - 1) }
  },
  'math.make10': (rng) => {
    const a = int(rng, 1, 9)
    return { q: `${a} + ? = 10`, c: String(10 - a), wrong: String(Math.max(0, 9 - a)) }
  },
  'math.count': (rng) => {
    const n = int(rng, 8, 20)
    return { q: `How many dots are there? (${n} dots)`, c: String(n), wrong: String(n - 1) }
  },
  'math.compare': (rng) => {
    const a = int(rng, 11, 19)
    const b = Number(String(a).split('').reverse().join('')) === a ? a + 1 : Number(String(a).split('').reverse().join(''))
    const more = Math.max(a, b)
    return { q: `Which is more: ${a} or ${b}?`, c: String(more), wrong: String(Math.min(a, b)) }
  },
  'words.spell': (rng) => {
    const [c, wrong] = pick(rng, SPELL_2)
    return { q: 'Which spelling is right?', c, wrong }
  },
  'words.sight': (rng) => {
    const [c, wrong] = pick(rng, SIGHT)
    return { q: 'Tap the word you hear.', c, wrong }
  },
  'words.list': (rng, words) => {
    const c = words.length > 0 ? pick(rng, words) : 'garden'
    const wrong = c.length > 4 ? `${c.slice(0, 2)}${c[3]}${c[2]}${c.slice(4)}` : `${c}e`
    return { q: `Spell the word: ${c}`, c, wrong }
  },
  'words.plural': (rng) => {
    const [one, c, wrong] = pick(rng, PLURALS)
    return { q: `One ${one}, two ...`, c, wrong }
  },
  'words.homophone': fromList(HOMOPHONES),
  'words.rhyme': (rng) => {
    const [w, c, wrong] = pick(rng, RHYMES)
    return { q: `Which word rhymes with ${w}?`, c, wrong }
  },
  'read.detail': fromList(READ_DETAIL),
  'read.infer': fromList(READ_INFER),
  'read.sequence': fromList(READ_SEQUENCE),
  'read.feel': fromList(READ_FEEL),
  'logic.pattern': fromList(PATTERNS),
  'logic.odd': fromList(ODD_ONE),
  'logic.numseq': (rng) => {
    const step = pick(rng, [2, 5, 10, 3])
    const start = int(rng, 1, 10)
    const seq = [0, 1, 2, 3].map((i) => start + i * step)
    const next = start + 4 * step
    return { q: `What comes next? ${seq.join(', ')}, ...`, c: String(next), wrong: String(next + 1) }
  },
}

/** Skills each sample child practises per subject, with how likely each answer is right. */
export interface SkillMix {
  readonly [subject: string]: readonly (readonly [skill: string, pRight: number])[]
}

export const MAYA_SKILLS: SkillMix = {
  math: [['math.add100r', 0.85], ['math.sub100r', 0.45], ['math.sub100', 0.85], ['math.place', 0.9], ['math.mult5', 0.88]],
  spelling: [['words.spell', 0.82], ['words.list', 0.85], ['words.plural', 0.9], ['words.homophone', 0.8]],
  reading: [['read.detail', 0.92], ['read.infer', 0.8], ['read.sequence', 0.88]],
  patterns: [['logic.pattern', 0.9], ['logic.numseq', 0.85], ['logic.odd', 0.9]],
}

export const THEO_SKILLS: SkillMix = {
  math: [['math.add10', 0.85], ['math.make10', 0.42], ['math.sub10', 0.75], ['math.count', 0.92], ['math.compare', 0.85]],
  spelling: [['words.sight', 0.85], ['words.rhyme', 0.82], ['words.spell', 0.7]],
  reading: [['read.detail', 0.85], ['read.feel', 0.88]],
  patterns: [['logic.pattern', 0.85], ['logic.numseq', 0.7]],
}

/** One practised question: the skill, whether it was right, and the text the parent sees. */
export function detailFor(rng: Rng, skill: string, ok: boolean, words: readonly string[]): DetailEntry {
  const make = MAKERS[skill] ?? MAKERS['math.add10']
  const item = make(rng, words)
  return { s: skill, ok, q: item.q, a: ok ? item.c : item.wrong, c: item.c }
}

export function pickSkill(rng: Rng, mix: SkillMix, subject: string): readonly [string, number] {
  return pick(rng, mix[subject] ?? mix.math)
}

export const MAYA_WORDS = ['rainbow', 'thunder', 'whisper', 'garden', 'planet', 'journey', 'pencil', 'bridge', 'castle', 'island'] as const

export const SAMPLE_LESSON = {
  title: 'Frogs grow up',
  text:
    'A frog starts life as a tiny egg in a pond. The egg hatches into a tadpole. A tadpole has a tail and ' +
    'breathes with gills, like a fish. As it grows, the tadpole gets back legs, then front legs. Its tail ' +
    'gets shorter and shorter. Soon it can breathe air with lungs. Now it is a young frog and can hop onto land. ' +
    'Grown-up frogs lay eggs in the water, and the life cycle starts again.',
  questions: [
    { prompt: 'What hatches out of a frog egg?', choices: ['A tadpole', 'A fish', 'A baby bird'], answer: 'A tadpole' },
    { prompt: 'How does a tadpole breathe?', choices: ['With gills', 'With lungs', 'Through its tail'], answer: 'With gills' },
    { prompt: 'Which legs grow first?', choices: ['Back legs', 'Front legs', 'All four at once'], answer: 'Back legs' },
    { prompt: 'What happens to the tail?', choices: ['It gets shorter', 'It gets longer', 'It turns blue'], answer: 'It gets shorter' },
    { prompt: 'Where do grown-up frogs lay their eggs?', choices: ['In the water', 'In a nest', 'Under a rock'], answer: 'In the water' },
  ],
} as const
