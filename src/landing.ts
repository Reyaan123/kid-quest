/**
 * Landing page (DESIGN 14.1): what Minute Jar is, two ways in (parent / child's device) and the
 * demo. The product picture is built from the real kit (jar, rows, request card), rendered inert.
 */
import './shared/theme.css'
import './landing.css'
import { esc } from './shared/dom'
import { BookOpen, Calculator } from './shared/icons'
import { button, chip, iconSquare, initUi, jar, list, listRow, requestCard, sectionLabel, wordmark } from './shared/ui'
import { CONTACT, OPERATOR, PRIVACY, hasContactEmail } from './parent/lib/privacy'

const FACTS = [
  ['Price', 'Free'],
  ['Ages', '5 to 11, kindergarten to grade 5'],
  ['Devices', 'iPad, iPhone, Android or any browser. No App Store.'],
  ['Setup', 'About 5 minutes, plus a few on your child’s device'],
] as const

const STEPS = [
  ['Practice adds minutes', 'A 5-question set adds 10 minutes. Kids can earn up to 60 min a day, or a limit you choose.'],
  ['Play spends them', 'Videos you pick from a curated library and two puzzle games run only while there’s time in the jar.'],
  ['You stay in charge', 'Play hours, bedtime, one-tap requests and a pause button, all from your phone.'],
] as const

/** Strip focusability from kit markup; the wrapper is also `inert`, this is belt and braces. */
const inertMarkup = (html: string): string => html.replace(/<(button|a) /g, '<$1 tabindex="-1" ')

function childScreen(): string {
  const rows = list(
    [
      listRow({ title: 'Math', sub: '5 questions · about 3 min', lead: iconSquare(Calculator, { subject: 'math' }), trail: chip('+10 min', 'minutes') }),
      listRow({ title: 'Reading', sub: '5 questions · about 4 min', lead: iconSquare(BookOpen, { subject: 'reading' }), trail: chip('+10 min', 'minutes') }),
    ],
    { className: 'list--plain' },
  )
  return `<div class="lp-screen lp-light">${jar({ balance: 36, cap: 60, size: 'home' })}${rows}</div>`
}

function phoneCard(): string {
  const card = requestCard({
    id: 'example',
    childName: 'Maya',
    avatar: 'teal',
    minutes: 10,
    reason: 'To finish my video',
    context: 'Played 37 min today · Earned 40 of 60 · 4 sets',
    expiresInMs: 8 * 60_000,
  }).replace(/btn--primary/g, 'btn--secondary')
  return inertMarkup(card)
}

function picture(): string {
  return (
    `<div class="lp-picture" role="group" aria-label="Example: the parent’s phone and the child’s screen">` +
    `<figure class="lp-side lp-side--phone"><div inert aria-hidden="true">${phoneCard()}</div><figcaption>On your phone, when Maya asks for more time</figcaption></figure>` +
    `<figure class="lp-side lp-side--child"><div inert aria-hidden="true">${inertMarkup(childScreen())}</div><figcaption>On Maya’s iPad, after four sets</figcaption></figure>` +
    `</div>`
  )
}

function facts(): string {
  const items = FACTS.map(([label, value]) => `<div class="lp-fact"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')
  return `<dl class="lp-facts">${items}</dl>`
}

function how(): string {
  const steps = STEPS.map(
    ([title, line], i) =>
      `<li class="lp-step"><span class="lp-step__n" aria-hidden="true">${i + 1}</span><div><h3>${esc(title)}</h3><p>${esc(line)}</p></div></li>`,
  ).join('')
  return (
    `<section aria-labelledby="how-title"><h2 class="lp-h2" id="how-title">How it works</h2><ol class="lp-steps" role="list">${steps}</ol>` +
    `<p class="lp-note">Minute Jar is its own space. It doesn’t control other apps, so setup shows you how to keep your child inside it with Guided Access or Screen Time. ` +
    `<a href="./kid/?demo=0">Open on my child’s device</a></p></section>`
  )
}

function privacy(): string {
  const groups = PRIVACY.map(
    (g) => `<div class="lp-group">${sectionLabel(g.title)}${list(g.items.map((t) => `<p class="lp-cell">${esc(t)}</p>`))}</div>`,
  ).join('')
  return (
    `<section id="privacy" aria-labelledby="privacy-title"><h2 class="lp-h2" id="privacy-title">Privacy</h2><div class="lp-groups">${groups}</div>` +
    `<p class="lp-note">Questions about your family’s data? Write to ${hasContactEmail() ? `<a href="${esc(CONTACT.href)}">${esc(CONTACT.label)}</a>` : esc(OPERATOR.email)}.</p></section>`
  )
}

function page(): string {
  return (
    `<header class="lp-top">${wordmark({ size: 24, href: './' })}${button({ label: 'Sign in', variant: 'quiet', href: './parent/?demo=0#signin', flush: true })}</header>` +
    `<main id="main" class="lp-main">` +
    `<section class="lp-hero"><div class="lp-hero__copy"><h1 class="lp-title"><span>Screen time that’s earned,</span> <span>not argued about.</span></h1>` +
    `<p class="lp-sub">Kids add minutes to a jar with short practice in math, words, reading and logic. You set the rules and answer requests from your phone.</p>` +
    `<div class="lp-cta">${button({ label: 'Set up as a parent', variant: 'primary', size: 'L', href: './parent/?demo=0#signup', block: 'phone' })}` +
    `${button({ label: 'Try the demo', variant: 'gray', size: 'L', href: './parent/?demo=1#today', block: 'phone' })}</div>` +
    `<p class="lp-foot-note">The demo is a sample family that lives only in this browser. No sign-up.</p></div>` +
    picture() +
    `</section>` +
    facts() +
    how() +
    privacy() +
    `</main>` +
    `<footer class="lp-foot"><div class="lp-foot__in"><p>Minute Jar · No ads, no tracking.</p><nav aria-label="Footer"><a href="#privacy">Privacy</a><a href="./parent/?demo=0#signin">Sign in</a></nav></div></footer>`
  )
}

initUi('parent')
const root = document.querySelector<HTMLElement>('#app')
if (root) root.innerHTML = page()
