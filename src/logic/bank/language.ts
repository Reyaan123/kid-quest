/**
 * Language guards for every kid-facing string (PRODUCT 14.4): US English only, no unsafe or
 * confusing words as wrong answers, and no sound-alike traps in audio-only items.
 * Used at runtime (word-list misspellings) and by the bank tests (lint over every string).
 */

/**
 * Words that must never appear as a wrong answer or a generated misspelling: slang, swearing,
 * drugs and drink, violence, religion, death, and archaic words a child would not know.
 * Real words that a misspelling generator can stumble into ("grape" → "rape", "clock" → "cock")
 * are listed on purpose.
 */
export const BLOCKED_WORDS: ReadonlySet<string> = new Set([
  // explicit, slang or rude
  'bussy', 'ass', 'arse', 'butt', 'bum', 'boob', 'boobs', 'tit', 'tits', 'cock', 'dick', 'dik', 'cum', 'fag', 'slut', 'porn',
  'sex', 'sexy', 'nude', 'rape', 'anal', 'piss', 'poo', 'poop', 'fart', 'crap', 'shit', 'damn', 'hell', 'suck', 'sucks',
  'pee', 'nazi', 'thot', 'simp', 'sus', 'pimp', 'hoe', 'ho', 'wtf', 'omg', 'lol', 'yo',
  // drugs, drink, smoking
  'drug', 'drugs', 'dram', 'hemp', 'weed', 'beer', 'wine', 'booze', 'drunk', 'vape', 'vapes', 'meth', 'coke',
  // violence and fear
  'flog', 'kill', 'dead', 'die', 'gun', 'guns', 'stab', 'bomb', 'gore', 'blood', 'murder',
  // religion, death and archaic words
  'god', 'gods', 'sin', 'sins', 'urn', 'unto', 'thou', 'thee', 'hath', 'nav', 'awry',
])

/** A token is blocked if it, or its lowercase form, is on the list. */
export function isBlocked(word: string): boolean {
  return BLOCKED_WORDS.has(word.toLowerCase())
}

/**
 * British spellings and words (and their US replacements). The app is US English everywhere,
 * including "practice" as noun and verb.
 */
export const UK_PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/\b(colour|favour|flavour|behaviour|neighbour|harbour|honour|humour|labour|odour|rumour|vapour|armour|parlour|savour)(s|ed|ing|ite|ites|ful|hood|ly)?\b/i, 'use -or (color, vapor, neighbor)'],
  [/\b(metre|litre|centimetre|millimetre|kilometre|centre|theatre|fibre|calibre)s?\b/i, 'use -er (meter, liter, center)'],
  [/\bpractis(e|es|ed|ing)\b/i, 'use practice for noun and verb'],
  [/\b(organis|realis|recognis|apologis|memoris|organis|criticis|emphasis|summaris|categoris|prioritis|visualis|finalis|personalis)(e|es|ed|ing|ation)\b/i, 'use -ize'],
  [/\b(travell|pedall|cancell|labell|modell|signall|levell|fuell|marvell|totall|quarrell)(ed|ing|er|ers)\b/i, 'use a single l (traveled, pedaled, canceled)'],
  [/\b(grey|greys)\b/i, 'use gray'],
  [/\b(mum|mums|mummy)\b/i, 'use mom'],
  [/\bgran\b/i, 'use grandma'],
  [/\bbiscuits?\b/i, 'use cookie'],
  [/\bmaths\b/i, 'use math'],
  [/\b(towards|afterwards|backwards|forwards|upwards|downwards)\b/i, 'drop the s (toward, afterward)'],
  [/\b(whilst|amongst|learnt|spelt|dreamt|burnt)\b/i, 'use while, among, learned, spelled'],
  [/\bqueue\b/i, 'use line'],
  [/\btorch(es)?\b/i, 'use flashlight'],
  [/\btrapezium\b/i, 'use trapezoid'],
  [/\b(aeroplane|tyre|tyres|programme|cheque|kerb|pyjamas|jewellery|plough|draught|moult|mould|catalogue|defence|licence|offence|enquire)\b/i, 'use the US spelling'],
  [/\b(rock pools?)\b/i, 'use tide pool'],
  [/\b(have a go|have another go)\b/i, 'use try'],
  [/\b(rubbish|holiday|holidays|car park|footpath|pavement|lorry|nappy|sweets|petrol|fortnight)\b/i, 'use the US word'],
]

/** Every British form found in `text`, as "found → fix" lines (empty when the text is US English). */
export function ukProblems(text: string): string[] {
  const out: string[] = []
  for (const [re, fix] of UK_PATTERNS) {
    const m = re.exec(text)
    if (m) out.push(`${m[0]} → ${fix}`)
  }
  return out
}

/**
 * Words that sound the same. An audio-only item ("Tap the word you hear") must never offer a
 * sound-alike of the answer as a wrong choice, because the child picks exactly what they heard.
 */
export const SOUND_ALIKES: readonly (readonly string[])[] = [
  ['one', 'won'], ['two', 'too', 'to'], ['four', 'for', 'fore'], ['eight', 'ate'], ['here', 'hear'], ['there', 'their', 'they’re', "they're"],
  ['sun', 'son'], ['see', 'sea'], ['be', 'bee'], ['by', 'buy', 'bye'], ['no', 'know'], ['knew', 'new'], ['right', 'write'],
  ['blue', 'blew'], ['red', 'read'], ['hi', 'high'], ['so', 'sew'], ['some', 'sum'], ['would', 'wood'], ['where', 'wear'],
  ['hour', 'our'], ['flour', 'flower'], ['meet', 'meat'], ['week', 'weak'], ['tail', 'tale'], ['pair', 'pear'], ['whole', 'hole'],
  ['made', 'maid'], ['road', 'rode'], ['sail', 'sale'], ['mail', 'male'], ['night', 'knight'], ['not', 'knot'], ['dear', 'deer'],
  ['bear', 'bare'], ['plain', 'plane'], ['weight', 'wait'], ['piece', 'peace'], ['threw', 'through'], ['wore', 'war'],
  ['fur', 'fir'], ['the', 'thuh', 'thu', 'tha'], ['you', 'ewe', 'yoo'], ['are', 'r'], ['your', 'you’re', "you're"],
]

/** True if `a` and `b` are different words that sound the same. */
export function soundsSame(a: string, b: string): boolean {
  const x = a.toLowerCase()
  const y = b.toLowerCase()
  return x !== y && SOUND_ALIKES.some((group) => group.includes(x) && group.includes(y))
}
