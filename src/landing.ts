/**
 * Landing page (DESIGN 14.1): what Minute Jar is, two ways in (parent / child's device) and the
 * demo. The product picture is the real request card and jar from the kit, not an illustration.
 */
import './shared/theme.css'
import './landing.css'
import { esc } from './shared/dom'
import { button, initUi, jar, requestCard, wordmark } from './shared/ui'

const STEPS = [
  ['Practice adds minutes', 'A 5-question set adds 10 minutes, up to a daily limit you choose.'],
  ['Play spends them', 'Videos you pick and two puzzle games run only while there’s time in the jar.'],
  ['You stay in charge', 'Play hours, bedtime, one-tap requests and a pause button, all from your phone.'],
] as const

const PRIVACY = [
  'Children are a nickname, a colour and a grade level. No last names, birthdays, photos or email.',
  'Children can’t type anything that leaves the device except the code that links it.',
  'No ads, no analytics, no tracking, no third-party scripts. Fonts ship with the app.',
  'Practice details are kept for 120 days. Removing a child or your account deletes everything.',
]

/** The example composition: inert, so its buttons can't be focused or pressed. */
function example(): string {
  const card = requestCard({
    id: 'example',
    childName: 'Maya',
    avatar: 'teal',
    minutes: 10,
    reason: 'To finish my video',
    context: 'Played 45 min today · Earned 60 of 60 · 3 sets',
    expiresInMs: 8 * 60_000,
  }).replace(/<button /g, '<button tabindex="-1" ')
  return (
    `<figure class="lp-example">` +
    `<div class="lp-example__parts" inert aria-hidden="true">${card}<div class="lp-example__jar">${jar({ balance: 24, cap: 60, size: 'home' })}</div></div>` +
    `<figcaption class="lp-example__caption">Example: Maya asks for 10 more minutes; her jar holds 24 of today’s 60.</figcaption></figure>`
  )
}

function page(): string {
  const steps = STEPS.map(([title, line], i) => `<li class="lp-step"><h3 class="t-h3"><span class="lp-step__n">${i + 1}</span>${esc(title)}</h3><p class="ink-2">${esc(line)}</p></li>`).join('')
  return (
    `<header class="lp-top">${wordmark({ size: 24, href: './' })}${button({ label: 'Sign in', variant: 'quiet', href: './parent/#signin' })}</header>` +
    `<main id="main" class="lp-main">` +
    `<section class="lp-hero"><div class="lp-hero__text">` +
    `<h1 class="t-display">Screen time that’s earned, not argued about.</h1>` +
    `<p class="lp-sub">Kids add minutes to a jar with short practice in math, words, reading and logic. You set the rules and answer requests from your phone.</p>` +
    `<div class="lp-cta">` +
    button({ label: 'Set up as a parent', variant: 'primary', size: 'L', href: './parent/#signup' }) +
    button({ label: 'Set up a child’s device', variant: 'secondary', size: 'L', href: './kid/' }) +
    `</div>` +
    button({ label: 'Try the demo, no sign-up', variant: 'quiet', href: './parent/?demo=1', flush: true }) +
    `</div>${example()}</section>` +
    `<section class="lp-how" aria-labelledby="how-title"><h2 class="t-h2" id="how-title">How it works</h2><ol class="lp-steps" role="list">${steps}</ol></section>` +
    `<section class="lp-privacy" id="privacy" aria-labelledby="privacy-title"><h2 class="t-h2" id="privacy-title">Privacy</h2><ul class="lp-bullets">${PRIVACY.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>` +
    `</main>` +
    `<footer class="lp-foot"><p>No ads, no tracking. Children are a nickname and a colour.</p><a href="#privacy">Privacy</a></footer>`
  )
}

initUi('parent')
const root = document.querySelector<HTMLElement>('#app')
if (root) root.innerHTML = page()
