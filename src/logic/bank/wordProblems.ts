/**
 * Word-problem templates (PRODUCT 14.4). WORD_1: one step, grades 2-3. WORD_2: two steps, grades 4-5.
 * Every template draws its numbers from the injected rng, so the answer is always a whole number
 * a child can work out, and every wrong answer is a slip a child really makes.
 */
import type { Rng } from '../types'
import type { WordProblem } from './types'
import { DIVIDE as D, MINUS as M, TIMES as X, int, name, one, plural, twoNames } from './util'

type Template = (rng: Rng) => WordProblem

/** Builds a problem; keeps only whole, non-negative, distinct wrongs and pads with near misses if too few. */
function mk(prompt: string, answer: number, wrong: readonly number[], explain: string): WordProblem {
  // "How many together / in all?" adding problems never offer one of the numbers given in the story.
  const given = /together|in all|for both|altogether/i.test(prompt) && !/[×÷]/.test(explain) ? (prompt.match(/\d+/g) ?? []).map(Number) : []
  const ok = (n: number): boolean => Number.isInteger(n) && n > 0 && n !== answer && !given.includes(n)
  let kept = [...new Set(wrong.filter(ok))]
  if (kept.length < 3) kept = [...new Set([...kept, ...[answer + 10, answer - 10, answer + 1, answer - 1, answer + 2, answer + 100].filter(ok)])]
  const text = { prompt: singular(prompt), explain: singular(explain) }
  return { ...text, answer, wrong: kept.slice(0, 4), restate: restateFrom(text.explain, answer) }
}

/** Nouns the templates count; exactly "1 <plural>" is rewritten to the singular ("1 dollars" -> "1 dollar"). */
const SINGULAR: Readonly<Record<string, string>> = {
  dollars: 'dollar', cents: 'cent', grams: 'gram', liters: 'liter', meters: 'meter', kilograms: 'kilogram', minutes: 'minute', hours: 'hour',
  pages: 'page', cards: 'card', stickers: 'sticker', muffins: 'muffin', pencils: 'pencil', marbles: 'marble', chairs: 'chair', children: 'child',
  books: 'book', balloons: 'balloon', cookies: 'cookie', shells: 'shell', teams: 'team', bags: 'bag', crayons: 'crayon', coins: 'coin',
  tickets: 'ticket', seedlings: 'seedling', apples: 'apple', birds: 'bird', games: 'game', bottles: 'bottle', shirts: 'shirt', packs: 'pack',
  trays: 'tray', laps: 'lap', rows: 'row', buses: 'bus', toys: 'toy', cars: 'car', piles: 'pile', boxes: 'box', friends: 'friend', legs: 'leg',
}
export function singular(text: string): string {
  const fixed = text.replace(/(^|[^\d.,/])1 ([a-z]+)/g, (m, lead: string, noun: string) => (SINGULAR[noun] ? `${lead}1 ${SINGULAR[noun]}` : m))
  return fixed.replace(/\b(1 [a-z]+) are\b/g, '$1 is')
}

/**
 * The "Right: …" line restates the final equation of the explanation ("45 − 12 = 33 books"),
 * not a bare number. Falls back to the answer when there is no final equation.
 */
export function restateFrom(explain: string, answer: number): string {
  const body = explain.replace(/, so [^=]*$/, '').replace(/\.$/, '')
  const last = body.split(/, then |, so |, /).pop()?.trim() ?? ''
  return new RegExp(`= ${answer}( [a-z²]+)?$`, 'i').test(last) ? last : String(answer)
}

/**
 * Wrong answers for "how many together?" problems. Never one of the two parts (a child who picks a
 * part did not read the question; "together" cannot be less than a part). Real slips only: subtracted,
 * off by ten either way, or added the tens only.
 */
export function togetherWrongs(a: number, b: number): number[] {
  const sum = a + b
  const tensOnly = (Math.floor(a / 10) + Math.floor(b / 10)) * 10
  const subtracted = Math.abs(a - b)
  return [...(subtracted >= 2 ? [subtracted] : []), sum + 10, sum - 10, tensOnly, sum + 100, sum - 1].filter((n) => n !== a && n !== b)
}

const pad2 = (n: number): string => String(n).padStart(2, '0')

export const WORD_1: readonly Template[] = [
  (r) => { const w = name(r), a = int(r, 12, 45), b = int(r, 11, 50)
    return mk(`${w} has ${a} stickers and gets ${b} more. How many stickers does ${w} have now?`, a + b, [a - b, a, b, a + b + 10], `${a} + ${b} = ${a + b}, so ${w} has ${a + b} stickers.`) },
  (r) => { const a = int(r, 30, 90), b = int(r, 10, 25)
    return mk(`A class has ${a} library books and returns ${b} of them. How many books does the class still have?`, a - b, [a + b, b, a - b + 1], `${a} ${M} ${b} = ${a - b}, so the class has ${a - b} books left.`) },
  (r) => { const k = int(r, 3, 9)
    return mk(`${name(r)} puts 5 apples in each of ${k} baskets. How many apples are there in all?`, 5 * k, [k + 5, 5 * (k + 1), 5 * (k - 1), k], `${k} ${X} 5 = ${5 * k}, so there are ${5 * k} apples.`) },
  (r) => { const k = int(r, 6, 20)
    return mk(`${name(r)} gives 2 pencils to each of ${k} children. How many pencils are given out?`, 2 * k, [k + 2, k, 2 * k + 2, 2 * k - 2], `${k} ${X} 2 = ${2 * k}, so ${2 * k} pencils are given out.`) },
  (r) => { const w = name(r), k = int(r, 3, 9)
    return mk(`A pack holds 10 pencils. ${w} buys ${k} packs. How many pencils is that?`, 10 * k, [k + 10, 10 * (k + 1), 10 * (k - 1), k], `${k} ${X} 10 = ${10 * k}, so ${w} has ${10 * k} pencils.`) },
  (r) => { const w = name(r), k = int(r, 3, 9), x = 4 * k
    return mk(`${w} shares ${x} marbles equally among 4 friends. How many marbles does each friend get?`, k, [x - 4, k + 1, k - 1, x], `${x} ${D} 4 = ${k}, so each friend gets ${k} marbles.`) },
  (r) => { const [p, q] = twoNames(r), k = int(r, 6, 25), x = 2 * k
    return mk(`${p} and ${q} share ${x} cards equally. How many cards does each of them get?`, k, [x - 2, k + 1, x, k - 1], `${x} ${D} 2 = ${k}, so each gets ${k} cards.`) },
  (r) => { const k = int(r, 3, 12), x = 5 * k
    return mk(`${name(r)} puts ${x} crayons into 5 equal boxes. How many crayons are in each box?`, k, [x - 5, k + 1, x, k - 1], `${x} ${D} 5 = ${k}, so each box has ${k} crayons.`) },
  (r) => { const a = int(r, 15, 55), b = int(r, 10, 40)
    return mk(`A pencil costs ${a} cents and an eraser costs ${b} cents. How many cents do they cost together?`, a + b, togetherWrongs(a, b), `${a} + ${b} = ${a + b}, so they cost ${a + b} cents.`) },
  (r) => { const w = name(r), p = int(r, 21, 89)
    return mk(`${w} has 100 cents and buys a toy that costs ${p} cents. How many cents does ${w} have left?`, 100 - p, [p, 110 - p, 90 - p, 101 - p], `100 ${M} ${p} = ${100 - p}, so ${w} has ${100 - p} cents left.`) },
  (r) => { const a = int(r, 40, 95), b = int(r, 10, a - 10)
    return mk(`A ribbon is ${a} cm long. ${name(r)} cuts off ${b} cm. How many cm of ribbon are left?`, a - b, [a + b, b, a - b + 1], `${a} ${M} ${b} = ${a - b}, so ${a - b} cm are left.`) },
  (r) => { const a = int(r, 15, 50), b = int(r, 12, 45)
    return mk(`Two sticks, ${a} cm and ${b} cm, are laid end to end. How many cm long are they together?`, a + b, togetherWrongs(a, b), `${a} + ${b} = ${a + b}, so they are ${a + b} cm long.`) },
  (r) => { const [p, q] = twoNames(r), a = int(r, 25, 60), b = int(r, 10, a - 5)
    return mk(`${p} has ${a} marbles and ${q} has ${b}. How many more marbles does ${p} have?`, a - b, [a + b, b, a - b + 1, a - b - 1], `${a} ${M} ${b} = ${a - b}, so ${p} has ${a - b} more.`) },
  (r) => { const x = int(r, 15, 60), y = int(r, 10, 35)
    return mk(`There are ${x} children on a bus. ${y} more get on. How many children are on the bus now?`, x + y, [x - y, x, y, x + y - 1], `${x} + ${y} = ${x + y}, so ${x + y} children are on the bus.`) },
  (r) => { const a = int(r, 24, 60), b = int(r, 5, 20)
    return mk(`${name(r)} bakes ${a} cookies and ${b} get eaten. How many cookies are left?`, a - b, [a + b, b, a - b - 1], `${a} ${M} ${b} = ${a - b}, so ${a - b} cookies are left.`) },
  (r) => { const w = name(r), a = int(r, 20, 80), b = int(r, 5, a - 5)
    return mk(`A game costs ${a} dollars. ${w} has ${b} dollars. How many more dollars does ${w} need?`, a - b, [a + b, b, a, a - b + 1], `${a} ${M} ${b} = ${a - b}, so ${w} needs ${a - b} more dollars.`) },
  (r) => { const k = int(r, 5, 25)
    return mk(`${name(r)} counts ${k} birds in a tree. How many legs do the birds have in all?`, 2 * k, [k + 2, k, 2 * k + 2, 2 * k - 2], `${k} ${X} 2 = ${2 * k}, so the birds have ${2 * k} legs.`) },
  (r) => { const k = int(r, 4, 15)
    return mk(`${name(r)} has ${k} coins worth 5 cents each. How many cents is that in all?`, 5 * k, [k + 5, 5 * (k + 1), 5 * (k - 1), k], `${k} ${X} 5 = ${5 * k}, so the coins are worth ${5 * k} cents.`) },
  (r) => { const k = int(r, 3, 9)
    return mk(`${name(r)} saves ${k} coins worth 10 cents each. How many cents is that in all?`, 10 * k, [k + 10, 10 * (k + 1), 10 * (k - 1), k], `${k} ${X} 10 = ${10 * k}, so ${10 * k} cents are saved.`) },
  (r) => { const k = int(r, 4, 15), x = 3 * k
    return mk(`${name(r)} puts ${x} cards into 3 equal piles. How many cards are in each pile?`, k, [x - 3, k + 1, x, k - 1], `${x} ${D} 3 = ${k}, so each pile has ${k} cards.`) },
  (r) => { const k = int(r, 3, 12)
    return mk(`A hall has ${k} rows of 10 chairs. How many chairs are in the hall?`, 10 * k, [k + 10, 10 * (k + 1), 10 * (k - 1), k], `${k} ${X} 10 = ${10 * k}, so the hall has ${10 * k} chairs.`) },
  (r) => { const w = name(r), a = int(r, 10, 30), b = int(r, 10, 30), c = int(r, 10, 30)
    return mk(`${w} has ${a} red, ${b} blue and ${c} green balloons. How many balloons does ${w} have in all?`, a + b + c, [a + b, b + c, a + b + c - 10], `${a} + ${b} + ${c} = ${a + b + c}, so ${w} has ${a + b + c} balloons.`) },
  (r) => { const [p, q] = twoNames(r), a = int(r, 110, 140), d = int(r, 4, 18), b = a - d
    return mk(`${p} is ${a} cm tall and ${q} is ${b} cm tall. How many cm taller is ${p}?`, d, [a + b, d + 1, d - 1, b], `${a} ${M} ${b} = ${d}, so ${p} is ${d} cm taller.`) },
  (r) => { const a = int(r, 50, 100), b = int(r, 20, a - 10)
    return mk(`A shelf is ${a} cm long. Books take up ${b} cm. How many cm of space are left?`, a - b, [a + b, b, a - b + 1], `${a} ${M} ${b} = ${a - b}, so ${a - b} cm are left.`) },
  (r) => { const w = name(r), a = int(r, 20, 50), b = int(r, 15, 45)
    return mk(`${w} finds ${a} shells on Monday and ${b} on Tuesday. How many shells is that in all?`, a + b, togetherWrongs(a, b), `${a} + ${b} = ${a + b}, so ${w} finds ${a + b} shells.`) },
  (r) => { const w = name(r), k = int(r, 3, 12), x = 5 * k
    return mk(`${w} packs ${x} apples, 5 in each bag. How many bags does ${w} fill?`, k, [x - 5, k + 1, x, 5], `${x} ${D} 5 = ${k}, so ${k} bags are filled.`) },
  (r) => { const k = int(r, 4, 12)
    return mk(`Each game lasts 5 minutes. ${name(r)} plays ${k} games. How many minutes is that in all?`, 5 * k, [k + 5, 5 * (k + 1), 5 * (k - 1), k], `${k} ${X} 5 = ${5 * k}, so the games take ${5 * k} minutes.`) },
  (r) => { const a = int(r, 60, 99), b = int(r, 10, a - 10)
    return mk(`A book has ${a} pages. ${name(r)} has read ${b} pages. How many pages are left to read?`, a - b, [a + b, b, a - b + 10], `${a} ${M} ${b} = ${a - b}, so ${a - b} pages are left.`) },
  (r) => { const k = int(r, 4, 14), x = 2 * k
    return mk(`${x} players make teams of 2. How many teams are there?`, k, [x - 2, k + 1, 2, x], `${x} ${D} 2 = ${k}, so there are ${k} teams.`) },
  (r) => { const k = int(r, 3, 9)
    return mk(`Each toy car costs 5 dollars. ${name(r)} buys ${k} cars. How many dollars is that?`, 5 * k, [k + 5, 5 * (k + 1), 5 * (k - 1), k], `${k} ${X} 5 = ${5 * k}, so the cars cost ${5 * k} dollars.`) },
  (r) => { const a = int(r, 20, 60), b = int(r, 5, Math.min(20, a - 5))
    return mk(`${name(r)} blows up ${a} balloons and ${b} pop. How many balloons are left?`, a - b, [a + b, b, a - b + 1], `${a} ${M} ${b} = ${a - b}, so ${a - b} balloons are left.`) },
  (r) => { const k = int(r, 4, 20)
    return mk(`Each ticket costs 2 dollars. ${name(r)} buys ${k} tickets. How many dollars is that?`, 2 * k, [k + 2, k, 2 * k + 2, 2 * k - 2], `${k} ${X} 2 = ${2 * k}, so the tickets cost ${2 * k} dollars.`) },
  (r) => { const k = int(r, 3, 12)
    return mk(`A tray holds 10 seedlings. The garden shop has ${k} trays. How many seedlings is that?`, 10 * k, [k + 10, 10 * (k + 1), 10 * (k - 1), k], `${k} ${X} 10 = ${10 * k}, so there are ${10 * k} seedlings.`) },
  (r) => { const w = name(r), a = int(r, 12, 40), b = int(r, 8, 35)
    return mk(`A book costs ${a} dollars and a puzzle costs ${b} dollars. How many dollars does ${w} pay for both?`, a + b, togetherWrongs(a, b), `${a} + ${b} = ${a + b}, so ${w} pays ${a + b} dollars.`) },
]

export const WORD_2: readonly Template[] = [
  (r) => { const w = name(r), k = int(r, 3, 8), m = int(r, 4, 12), g = int(r, 2, 9)
    return mk(`${w} buys ${k} packs of ${m} pencils and gives away ${g}. How many pencils does ${w} have left?`, k * m - g, [k * m, k + m - g, m - g, k * m + g], `${k} ${X} ${m} = ${k * m} pencils, then ${k * m} ${M} ${g} = ${k * m - g}.`) },
  (r) => { const w = name(r), a = int(r, 3, 12), b = int(r, 4, 15), left = int(r, 2, 20)
    return mk(`${w} has ${a + b + left} dollars and buys a pen for ${a} and a notebook for ${b}. How many dollars are left?`, left, [a + b, a + b + left - a, a + b + left - b, a + b + left + a + b], `${a} + ${b} = ${a + b}, then ${a + b + left} ${M} ${a + b} = ${left}.`) },
  (r) => { const l = int(r, 4, 9), w = int(r, 3, 8), c = int(r, 2, 5)
    return mk(`A garden is ${l} m by ${w} m. Turf costs ${c} dollars per square meter. How many dollars does the turf cost?`, l * w * c, [l * w, (l + w) * c, 2 * (l + w) * c, l * w + c], `${l} ${X} ${w} = ${l * w} m², then ${l * w} ${X} ${c} = ${l * w * c}.`) },
  (r) => { const l = int(r, 4, 12), w = int(r, 3, 9), c = int(r, 2, 6)
    return mk(`A garden is ${l} m by ${w} m. Fencing costs ${c} dollars per meter. How many dollars does fencing all around cost?`, 2 * (l + w) * c, [l * w * c, 2 * (l + w), (l + w) * c, l * w], `${l} + ${w} = ${l + w}, doubled is ${2 * (l + w)} m, then ${2 * (l + w)} ${X} ${c} = ${2 * (l + w) * c}.`) },
  (r) => { const h = int(r, 1, 11), sm = int(r, 35, 55), em = int(r, 10, 40), ans = 60 - sm + em
    return mk(`Practice starts at ${h}:${pad2(sm)} and ends at ${h + 1}:${pad2(em)}. How many minutes does practice last?`, ans, [em, 60 - sm, sm + em, ans + 10], `${h}:${pad2(sm)} to ${h + 1}:00 is ${60 - sm} minutes, then ${60 - sm} + ${em} = ${ans} minutes.`) },
  (r) => { const w = name(r), k = int(r, 3, 8), m = int(r, 6, 12), e = int(r, 3, 15)
    return mk(`${w} bakes ${k} trays of ${m} muffins and then 1 extra tray of ${e}. How many muffins is that in all?`, k * m + e, [k * m, k + m + e, (k + 1) * m, k * m - e], `${k} ${X} ${m} = ${k * m}, then ${k * m} + ${e} = ${k * m + e} muffins.`) },
  (r) => { const w = name(r), a = int(r, 3, 9), b = int(r, 3, 9)
    return mk(`${w} has ${a} bags of 6 marbles and ${b} bags of 8 marbles. How many marbles does ${w} have?`, 6 * a + 8 * b, [6 * a, 8 * b, 14 * (a + b), a + b + 14], `${a} ${X} 6 = ${6 * a}, ${b} ${X} 8 = ${8 * b}, so ${6 * a} + ${8 * b} = ${6 * a + 8 * b}.`) },
  (r) => { const w = name(r), k = int(r, 2, 5), f = int(r, 2, 5), t = int(r, 2, 6), m = f * t
    return mk(`${w} buys ${k} packs of ${m} cards and shares them equally among ${f} friends. How many cards does each friend get?`, k * t, [k * m, t, k + t, k * m + f], `${k} ${X} ${m} = ${k * m} cards, then ${k * m} ${D} ${f} = ${k * t}.`) },
  (r) => { const w = name(r), x = int(r, 8, 30), y = int(r, 8, 30), left = int(r, 5, 40)
    return mk(`A book has ${x + y + left} pages. ${w} reads ${x} on Monday and ${y} on Tuesday. How many pages are left?`, left, [x + y, x + y + left - x, x + y + left - y, x + y + left + x + y], `${x} + ${y} = ${x + y}, then ${x + y + left} ${M} ${x + y} = ${left} pages.`) },
  (r) => { const x = int(r, 20, 40), y = int(r, 5, 15), z = int(r, 3, 12)
    return mk(`${x} children are on a bus. At the stop ${y} get off and ${z} get on. How many children are on the bus now?`, x - y + z, [x - y, x + y + z, x + z, x - y - z], `${x} ${M} ${y} = ${x - y}, then ${x - y} + ${z} = ${x - y + z} children.`) },
  (r) => { const w = name(r), k = int(r, 2, 6), c = int(r, 5, 15), n = Math.ceil((k * c + 1) / 10) * 10
    return mk(`${w} buys ${k} tickets at ${c} dollars each and pays with ${n} dollars. How many dollars change does ${w} get?`, n - k * c, [k * c, n - c, n + k * c, n - k * c + 10], `${k} ${X} ${c} = ${k * c}, then ${n} ${M} ${k * c} = ${n - k * c} dollars.`) },
  (r) => { const w = name(r), a = int(r, 6, 12), b = int(r, 8, 15), t = int(r, 3, 6)
    return mk(`A hall has ${a} rows of ${b} chairs. ${w} takes away ${t} chairs. How many chairs are in the hall now?`, a * b - t, [a * b, a + b - t, a * b + t, b - t], `${a} ${X} ${b} = ${a * b}, then ${a * b} ${M} ${t} = ${a * b - t} chairs.`) },
  (r) => { const w = name(r), a = int(r, 3, 9), k = int(r, 4, 10), s = int(r, 2, 3 * k - 1)
    return mk(`${w} saves ${a} dollars each week for ${k} weeks and then spends ${s}. How many dollars are left?`, a * k - s, [a * k, a + k - s, a * k + s, a - s], `${a} ${X} ${k} = ${a * k}, then ${a * k} ${M} ${s} = ${a * k - s} dollars.`) },
  (r) => { const l = int(r, 6, 12), w = int(r, 4, 9), rug = int(r, 4, 20)
    return mk(`A floor is ${l} m by ${w} m. A rug covers ${rug} square meters. How many square meters are not covered?`, l * w - rug, [l * w, 2 * (l + w) - rug, l * w + rug, rug], `${l} ${X} ${w} = ${l * w} m², then ${l * w} ${M} ${rug} = ${l * w - rug}.`) },
  (r) => { const [p, q] = twoNames(r), x = int(r, 12, 40)
    return mk(`${p} has ${x} stickers. ${q} has twice as many as ${p}, plus 3 more. How many stickers does ${q} have?`, 2 * x + 3, [2 * x, x + 3, 2 * x - 3, x + x + x], `2 ${X} ${x} = ${2 * x}, then ${2 * x} + 3 = ${2 * x + 3} stickers.`) },
  (r) => { const [p, q] = twoNames(r), x = int(r, 25, 60), y = int(r, 5, 20)
    return mk(`${p} has ${x} cards. ${q} has ${y} fewer than ${p}. How many cards do they have together?`, x + x - y, [x - y, x + y, x + x, x + x + y], `${q} has ${x} ${M} ${y} = ${x - y}, so ${x} + ${x - y} = ${x + x - y} cards.`) },
  (r) => { const w = name(r), bag = one(r, [1000, 1200, 1500]), g = one(r, [100, 150, 200, 250, 300]), k = int(r, 2, 4)
    if (g * k > bag - 100) return mk(`${w} uses 250 grams of flour for each batch of cookies. A bag has 1000 grams. After 2 batches, how many grams are left?`, 500, [250, 750, 1500], `2 ${X} 250 = 500 g, then 1000 ${M} 500 = 500 g.`)
    return mk(`${w} uses ${g} grams of flour for each batch of cookies. A bag has ${bag} grams. After ${plural(k, 'batch', 'batches')}, how many grams are left?`, bag - g * k, [g * k, bag - g, bag + g * k, g, bag - g * (k - 1), bag - g * (k + 1)], `${k} ${X} ${g} = ${g * k} g, then ${bag} ${M} ${g * k} = ${bag - g * k} g.`) },
  (r) => { const w = name(r), m = int(r, 50, 90), d = int(r, 3, 5)
    return mk(`${w} walks ${m} m to school and ${m} m back each day. How many meters does ${w} walk in ${d} days?`, 2 * m * d, [m * d, 2 * m, m + d, 2 * m + d], `${m} + ${m} = ${2 * m} m a day, then ${2 * m} ${X} ${d} = ${2 * m * d} m.`) },
  (r) => { const w = name(r), k = int(r, 3, 8), x = int(r, 2, 9), y = int(r, 3, 12)
    return mk(`${w} carries ${k} bags of ${x} kilograms and one box of ${y} kilograms. How many kilograms is that in all?`, k * x + y, [k * x, k + x + y, (k + 1) * x, k * x - y], `${k} ${X} ${x} = ${k * x} kg, then ${k * x} + ${y} = ${k * x + y} kg.`) },
  (r) => { const w = name(r), p = int(r, 8, 20), d = int(r, 3, 7), k = int(r, 10, 40)
    return mk(`${w} reads ${p} pages a day for ${d} days and has ${k} pages left. How many pages are in the book?`, p * d + k, [p * d, p + d + k, p * d - k, p * (d + 1) + k], `${p} ${X} ${d} = ${p * d}, then ${p * d} + ${k} = ${p * d + k} pages.`) },
  (r) => { const a = int(r, 8, 20), c = int(r, 4, 9), k = int(r, 2, 5)
    return mk(`A museum ticket is ${a} dollars for an adult and ${c} for a child. How many dollars for 2 adults and ${k} children?`, 2 * a + k * c, [a + c, 2 * a, k * c, (2 + k) * a], `2 ${X} ${a} = ${2 * a}, ${k} ${X} ${c} = ${k * c}, so ${2 * a} + ${k * c} = ${2 * a + k * c}.`) },
  (r) => { const w = name(r), f = int(r, 2, 6), s = int(r, 3, 9), y = int(r, 2, 12)
    return mk(`${w} has ${y + f * s} stickers, gives ${y} to a cousin and shares the rest equally among ${f} friends. How many does each friend get?`, s, [(y + f * s) / f, y + f * s - y, y, s + y], `${y + f * s} ${M} ${y} = ${f * s}, then ${f * s} ${D} ${f} = ${s} stickers each.`) },
  (r) => { const h = int(r, 1, 3), m = int(r, 10, 55)
    return mk(`A bus trip lasts ${h} ${h === 1 ? 'hour' : 'hours'} and ${m} minutes. How many minutes long is the trip?`, h * 60 + m, [h + m, h * 100 + m, h * 60, 60 + m], `${h} ${X} 60 = ${h * 60}, then ${h * 60} + ${m} = ${h * 60 + m} minutes.`) },
  (r) => { const x = 2 * int(r, 10, 30), y = int(r, 2, x / 2 - 1)
    return mk(`A class of ${x} children goes out. Half of them go to the park, and ${y} of those children bring a ball. How many in the park have no ball?`, x / 2 - y, [x / 2, x - y, x / 2 + y, y], `${x} ${D} 2 = ${x / 2}, then ${x / 2} ${M} ${y} = ${x / 2 - y} children.`) },
  (r) => { const w = name(r), k = int(r, 2, 4), y = int(r, 50, 150)
    return mk(`${w} runs ${k} laps of a 200 m track, then walks ${y} m more. How many meters is that in all?`, 200 * k + y, [200 * k, 200 + k + y, 200 * (k + 1) + y, 200 * k - y], `${k} ${X} 200 = ${200 * k} m, then ${200 * k} + ${y} = ${200 * k + y} m.`) },
  (r) => { const k = int(r, 2, 5), x = int(r, 15, 40), y = int(r, 2, 10)
    return mk(`A shirt costs ${x} dollars, and today ${y} dollars is taken off each shirt. How many dollars do ${k} shirts cost?`, (x - y) * k, [x * k - y, x * k, x - y, (x + y) * k], `${x} ${M} ${y} = ${x - y}, then ${x - y} ${X} ${k} = ${(x - y) * k} dollars.`) },
  (r) => { const k = int(r, 3, 8), s = int(r, 30, 50), t = int(r, 5, 25)
    return mk(`${k} buses each have ${s} seats. ${t} seats are empty. How many students are on the buses?`, k * s - t, [k * s, k + s - t, k * s + t, s - t], `${k} ${X} ${s} = ${k * s} seats, then ${k * s} ${M} ${t} = ${k * s - t} students.`) },
  (r) => { const w = name(r), b = int(r, 10, 40), a = int(r, 3, 9), d = int(r, 3, 6)
    return mk(`${w} has ${b} cards and collects ${a} more every day for ${d} days. How many cards does ${w} have then?`, b + a * d, [a * d, b + a + d, (b + a) * d, b + a], `${a} ${X} ${d} = ${a * d}, then ${b} + ${a * d} = ${b + a * d} cards.`) },
  (r) => { const w = name(r), x = int(r, 10, 20), k = int(r, 2, 4), left = x - 2 * k
    return mk(`A jug has ${x} liters. ${w} fills ${k} bottles of 2 liters each. How many liters are left in the jug?`, left, [2 * k, x - 2, x + 2 * k, x - k], `${k} ${X} 2 = ${2 * k} L, then ${x} ${M} ${2 * k} = ${left} liters.`) },
  (r) => { const w = name(r), k = int(r, 2, 6), a = int(r, 2, 4), m = int(r, 2, 6), b = int(r, 3, 6)
    return mk(`${w} buys ${k} juices at ${a} dollars each and ${m} snacks at ${b} dollars each. How many dollars is that in all?`, k * a + m * b, [k * a, m * b, (k + m) * (a + b), k + a + m + b], `${k} ${X} ${a} = ${k * a}, ${m} ${X} ${b} = ${m * b}, so ${k * a} + ${m * b} = ${k * a + m * b}.`) },
  (r) => { const w = name(r), k = int(r, 3, 6), x = int(r, 4, 9), a = k * x + int(r, 5, 30)
    return mk(`${w} has ${a} dollars and buys ${k} books at ${x} dollars each. How many dollars does ${w} have left?`, a - k * x, [k * x, a - x, a + k * x, a - k - x], `${k} ${X} ${x} = ${k * x}, then ${a} ${M} ${k * x} = ${a - k * x} dollars.`) },
]

/** A one-step template is add/subtract unless its explanation multiplies or divides. */
const isAddSub = (t: Template, rng: Rng): boolean => !/[×÷]/.test(t(rng).explain)

/**
 * Grade fit for one-step problems: level 1 uses only adding and subtracting (grade 2, 2.OA.1),
 * level 2 mixes in multiplying and dividing, level 3 leans on them (grade 3, 3.OA.3).
 */
export function word1Template(rng: Rng, level: 1 | 2 | 3): Template {
  const probe = (): number => 0.5
  const addSub = WORD_1.filter((t) => isAddSub(t, probe))
  const multDiv = WORD_1.filter((t) => !isAddSub(t, probe))
  if (level === 1) return one(rng, addSub)
  if (level === 3) return one(rng, rng() < 0.6 ? multDiv : WORD_1)
  return one(rng, WORD_1)
}

/** Two-step problems: level 1 avoids division and time, the harder templates come from level 2. */
export function word2Template(rng: Rng, level: 1 | 2 | 3): Template {
  const probe = (): number => 0.5
  const easy = WORD_2.filter((t) => !/[÷:]|minutes|half/i.test(`${t(probe).prompt} ${t(probe).explain}`))
  return one(rng, level === 1 ? easy : WORD_2)
}
