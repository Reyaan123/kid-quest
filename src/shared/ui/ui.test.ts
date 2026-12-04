import { describe, expect, it } from 'vitest'
import { Check, Clock, icon, strokeFor } from '../icons'
import { attrs, cx, num } from './attrs'
import { button, iconButton } from './button'
import { chipChoices, chipToggles, nextIndex, segmented, switchRow } from './controls'
import { chip, codeDisplay, groupCode, initial, monogram, percent, progressBar, progressSegments, splitStatValue, stat, stepSegments, streakLabel, streakRow } from './display'
import { counterText, codeField, selectField, stepValue, stepper, textField, textareaField } from './forms'
import { innerWallX, jar, jarGlyph, jarLabel, jarLevel, jarNumber, jarOverflow, jarSvg, ringDash, scaleMarks, wordmark } from './jar'
import { chipLabel, clock, cubicBezier, easeOut, jarChip, tickTimes } from './jarMotion'
import { list, listRow, pageHeader, panel, sectionFooter, sectionHeader } from './list'
import { badgeLabel, sidebar, tabBar } from './nav'
import { answerChoices, choiceLayout, correctHeadline, correctLead, wrongHeadline } from './quiz'
import { expiresText, requestActions, requestCard } from './request'
import { banner, demoStrip, emptyState, skeleton, skeletonRegion } from './states'

const EVIL = '<img src=x onerror=alert(1)>"'

describe('attrs', () => {
  it('escapes values, drops false/null and renders bare true', () => {
    expect(attrs({ title: EVIL, hidden: true, open: false, x: null })).toBe(' title="&lt;img src=x onerror=alert(1)&gt;&quot;" hidden')
  })
  it('ignores unsafe attribute names, handlers and script URLs', () => {
    expect(attrs({ 'onclick x': 'a', ok: 1 })).toBe(' ok="1"')
    expect(attrs({ onclick: 'alert(1)', onMouseOver: 'x' })).toBe('')
    expect(attrs({ href: 'javascript:alert(1)' })).toBe('')
    expect(attrs({ href: ' java\tscript:alert(1)' })).toBe('')
    expect(attrs({ href: 'data:text/html,x' })).toBe('')
    expect(attrs({ href: '#child/1' })).toBe(' href="#child/1"')
    expect(attrs({ href: 'https://example.com/a?b=1' })).toContain('https://')
    expect(attrs({ href: '../parent/' })).toBe(' href="../parent/"')
  })
  it('joins classes and formats negatives with a real minus', () => {
    expect(cx('a', false, 'b', undefined)).toBe('a b')
    expect(num(-3)).toBe('−3')
  })
})

describe('icons', () => {
  it('is decorative by default and labelled on request', () => {
    expect(icon(Clock)).toContain('aria-hidden="true"')
    const labelled = icon(Check, { label: EVIL })
    expect(labelled).toContain('role="img"')
    expect(labelled).toContain('<title>&lt;img')
    expect(labelled).not.toContain('<img')
  })
  it('thins the stroke at 28 px and above', () => {
    expect(strokeFor(20)).toBe(2)
    expect(strokeFor(28)).toBe(1.75)
    expect(icon(Clock, { size: 32 })).toContain('stroke-width="1.75"')
  })
})

describe('button', () => {
  it('renders variant, size and escaped label', () => {
    const out = button({ label: EVIL, variant: 'primary', size: 'L', block: true })
    expect(out).toContain('class="btn btn--primary btn--l btn--block"')
    expect(out).toContain('&lt;img')
    expect(out).toContain('type="button"')
  })
  it('keeps disabled buttons focusable with aria-disabled and a reason', () => {
    const out = button({ label: 'Save changes', disabled: true, describedBy: 'err-1' })
    expect(out).toContain('aria-disabled="true"')
    expect(out).toContain('aria-describedby="err-1"')
    expect(out).not.toContain(' disabled')
  })
  it('shows the spinner and aria-busy when busy, and renders links', () => {
    expect(button({ label: 'Give 10 min', busy: true })).toContain('aria-busy="true"')
    expect(button({ label: 'Give 10 min', busy: true })).toContain('class="spinner"')
    expect(button({ label: 'Sign in', variant: 'quiet', href: '#signin' })).toMatch(/^<a href="#signin"/)
  })
  it('requires a label on icon buttons', () => {
    expect(iconButton({ icon: Clock, label: 'Refresh' })).toContain('aria-label="Refresh"')
  })
})

describe('form fields', () => {
  it('links help and error to the input', () => {
    const out = textField({ id: 'email', label: 'Email', help: 'We never share it', error: EVIL })
    expect(out).toContain('for="email"')
    expect(out).toContain('aria-invalid="true"')
    expect(out).toContain('aria-describedby="email-error email-help"')
    expect(out).not.toContain('<img')
  })
  it('builds the code, select and textarea variants', () => {
    expect(codeField({ id: 'c', label: 'Code' })).toContain('maxlength="8"')
    expect(selectField({ id: 's', label: 'Zone', value: 'b', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] })).toContain('<option value="b" selected>')
    expect(textareaField({ id: 't', label: 'Words', value: EVIL, maxlength: 100 })).toContain('&lt;img')
  })
  it('shows the counter only within 20% of the limit', () => {
    expect(counterText(79, 100)).toBeNull()
    expect(counterText(80, 100)).toBe('80 / 100')
  })
  it('clamps stepper values and disables at the bounds', () => {
    expect(stepValue(5, -1, 5, 5, 300)).toBe(5)
    expect(stepValue(295, 1, 10, 5, 300)).toBe(300)
    const out = stepper({ label: 'Daily limit', value: 5, min: 5, max: 300, step: 5, unit: 'min a day' })
    expect(out).toContain('aria-label="Decrease daily limit" aria-disabled="true"')
  })
})

describe('controls', () => {
  it('renders a radiogroup with one tabbable checked radio', () => {
    const out = segmented({ label: 'Questions', value: '5', options: ['3', '5', '8'].map((v) => ({ value: v, label: v })) })
    expect(out).toContain('role="radiogroup"')
    expect(out.match(/tabindex="0"/g)).toHaveLength(1)
    expect(out).toContain('aria-checked="true" tabindex="0" data-value="5"')
  })
  it('makes the first chip tabbable when nothing is chosen yet', () => {
    const out = chipChoices({ label: 'Why?', value: '', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] })
    expect(out).toMatch(/aria-checked="false" tabindex="0" data-value="a"/)
    expect(chipToggles({ label: 'Days', values: ['mon'], options: [{ value: 'mon', label: 'M' }] })).toContain('role="checkbox" aria-checked="true"')
  })
  it('skips disabled radios when moving with arrows', () => {
    expect(nextIndex([true, false, true], 0, 1)).toBe(2)
    expect(nextIndex([true, false, true], 0, -1)).toBe(2)
    expect(nextIndex([false, false, true], 2, 1)).toBe(2)
  })
  it('labels the switch by its visible text', () => {
    const out = switchRow({ id: 'snd', label: 'Sounds', checked: true })
    expect(out).toContain('role="switch"')
    expect(out).toContain('aria-labelledby="snd-label"')
  })
})

describe('display', () => {
  it('builds chips and monograms', () => {
    expect(chip('+10 min', 'minutes')).toBe('<span class="chip chip--minutes">+10 min</span>')
    expect(initial('  maya')).toBe('M')
    expect(initial('')).toBe('?')
    expect(monogram('theo', 'teal', 56)).toContain('monogram--teal monogram--56')
    expect(monogram('x', 'hotpink')).toContain('monogram--blue')
  })
  it('shows a dash for missing stats instead of a fake zero', () => {
    expect(stat({ label: 'Played', value: null })).toContain('No data')
    expect(stat({ label: 'Played', value: 0 })).toContain('>0<')
  })
  it('exposes progress with aria values', () => {
    expect(percent(20, 60)).toBe(33.3)
    expect(percent(5, 0)).toBe(0)
    const bar = progressBar({ value: 70, max: 60, label: 'Earned today', earned: true })
    expect(bar).toContain('aria-valuenow="60"')
    expect(bar).toContain('--value:100%')
    expect(progressSegments(['right', 'current', 'upcoming'], 2)).toContain('aria-label="Question 2 of 3"')
  })
  it('describes the streak in words', () => {
    const days = ['done', 'done', 'today', 'future', 'future', 'off', 'off'] as const
    expect(streakLabel(2, [...days])).toBe(
      '2 days in a row. This week: Monday done, Tuesday done, Wednesday today, not yet, Thursday coming up, Friday coming up, Saturday day off, Sunday day off.',
    )
    expect(streakRow(1, [...days])).toContain('streak__dot--done')
  })
  it('groups and spells codes', () => {
    expect(groupCode('k7mp2qxr')).toBe('K7MP 2QXR')
    expect(codeDisplay('K7MP2QXR')).toContain('K 7 M P 2 Q X R')
  })
})

describe('lists and states', () => {
  it('renders link rows with a chevron and plain rows without', () => {
    expect(listRow({ title: 'Maya', href: '#child/1' })).toContain('icon--chevron')
    expect(listRow({ title: 'Maya' })).not.toContain('icon--chevron')
    expect(listRow({ title: EVIL, action: true })).toMatch(/^<button type="button" class="list-row list-row--action"/)
    expect(list(['<a>1</a>', '<a>2</a>'])).toBe('<ul class="list" role="list"><li><a>1</a></li><li><a>2</a></li></ul>')
  })
  it('builds headers and panels', () => {
    expect(sectionHeader({ title: 'Practice', link: { label: 'All activity', href: '#activity' } })).toContain('btn--quiet')
    expect(panel('x', { tone: 'jar', label: 'Request' })).toContain('role="region"')
    expect(pageHeader('Today', 'Wed, Dec 2')).toContain('page-header__meta')
  })
  it('designs empty, banner, demo and skeleton states', () => {
    expect(emptyState({ icon: Clock, title: 'Nothing yet today.' })).toContain('empty__square')
    expect(banner({ kind: 'error', text: 'Couldn’t load this.' })).toContain('role="alert"')
    expect(banner({ kind: 'offline', text: 'Offline.' })).toContain('role="status"')
    expect(demoStrip({ text: 'Demo', actions: [{ label: 'Exit demo' }] })).toContain('demo-strip__action')
    expect(skeleton({ kind: 'line', width: 60 })).toContain('--w:60%')
    expect(skeletonRegion('')).toContain('aria-busy="true"')
  })
})

describe('jar', () => {
  it('computes level and overflow', () => {
    expect(jarLevel(30, 60)).toBe(0.5)
    expect(jarLevel(90, 60)).toBe(1)
    expect(jarLevel(-1, 60)).toBe(0)
    expect(jarOverflow(75, 60)).toBe(15)
    expect(jar({ balance: 75, cap: 60 })).toContain('+15 min extra')
  })
  it('labels the jar with real minutes', () => {
    expect(jarLabel(1, 60)).toBe('1 minute in the jar')
    expect(jarLabel(24.6, 60, true)).toBe('24 minutes in the jar out of 60 for today')
    expect(jarSvg({ balance: 0, cap: 60 })).toContain('visibility="hidden"')
  })
  it('places scale marks every 10 minutes inside the wall', () => {
    expect(scaleMarks(60)).toHaveLength(5)
    expect(scaleMarks(10)).toHaveLength(0)
    expect(innerWallX(100)).toBeCloseTo(150.5)
    expect(innerWallX(190)).toBeLessThan(150.5)
    expect(jarSvg({ balance: 10, cap: 60, size: 'compact' })).not.toContain('var(--line-strong)')
  })
  it('shows seconds under a minute', () => {
    expect(jarNumber(42)).toBe('0:42')
    expect(jarNumber(24 * 60 + 5)).toBe('24')
  })
  it('renders the glyph and wordmark', () => {
    expect(jarGlyph(0)).not.toContain('data-glyph-fill')
    expect(wordmark({ href: '/' })).toContain('Minute Jar')
  })
})

describe('jar motion and chip', () => {
  it('matches the ease-out curve endpoints and stays monotonic', () => {
    expect(easeOut(0)).toBe(0)
    expect(easeOut(1)).toBe(1)
    expect(easeOut(0.5)).toBeGreaterThan(0.8)
    const linear = cubicBezier(0, 0, 1, 1)
    expect(linear(0.3)).toBeCloseTo(0.3, 3)
  })
  it('spreads at most 15 ticks', () => {
    expect(tickTimes(10)).toHaveLength(10)
    expect(tickTimes(40)).toHaveLength(15)
    expect(tickTimes(0)).toEqual([])
    expect(tickTimes(4)).toEqual([0.25, 0.5, 0.75, 1])
  })
  it('formats the countdown and its spoken label', () => {
    expect(clock(24 * 60)).toBe('24:00')
    expect(clock(42)).toBe('0:42')
    expect(clock(3900)).toBe('1:05:00')
    expect(chipLabel(24 * 60)).toBe('24 minutes left')
    expect(chipLabel(61)).toBe('2 minutes left')
    expect(chipLabel(60)).toBe('1 minute left')
    expect(jarChip(50, 60)).toContain('jar-chip--low')
  })
})

describe('quiz', () => {
  it('picks the layout from the choices', () => {
    expect(choiceLayout([{ text: '35' }, { text: '45' }])).toBe('grid')
    expect(choiceLayout([{ text: 'On the windowsill' }])).toBe('stack')
    expect(choiceLayout([{ text: 'blue circle', svg: '<svg/>' }])).toBe('shapes')
    expect(answerChoices({ promptId: 'p', items: [{ text: EVIL }] })).toContain('aria-labelledby="p"')
  })
  it('rotates the lead word and names streaks', () => {
    expect([0, 1, 2, 3, 4].map((i) => correctLead(i, 1))).toEqual(['Right', 'Yes', 'Correct', "That's it", 'Right'])
    expect(correctLead(2, 3)).toBe('Three in a row')
    expect(correctLead(4, 5)).toBe('Five in a row')
    expect(correctHeadline(0, 1, '47 + 38 = 85')).toBe('Right: 47 + 38 = 85')
    expect(wrongHeadline('35')).toBe('Not this one. The answer is 35.')
    expect(wrongHeadline('35', true)).toBe('The answer is 35.')
  })
})

describe('request card', () => {
  it('offers the requested amount as the one primary', () => {
    expect(requestActions(10).map((a) => a.label)).toEqual(['No', 'Give 5 min', 'Give 10 min'])
    expect(requestActions(5).map((a) => a.label)).toEqual(['No', 'Give 5 min'])
    expect(requestActions(15).map((a) => a.label)).toEqual(['No', 'Give 5 min', 'Give 10 min', 'Give 15 min'])
    expect(requestActions(5).filter((a) => a.primary)).toHaveLength(1)
  })
  it('rounds the expiry up and escapes the reason', () => {
    expect(expiresText(7.2 * 60_000)).toBe('Expires in 8 min')
    expect(expiresText(30_000)).toBe('Expires in under a minute')
    expect(expiresText(0)).toBe('Expired')
    const out = requestCard({ id: 'r1', childName: 'Maya', avatar: 'blue', minutes: 10, reason: EVIL, context: 'Played 45 min today', expiresInMs: 480_000 })
    expect(out).toContain('aria-label="Request from Maya"')
    expect(out).not.toContain('<img')
    expect(out.match(/btn--primary/g)).toHaveLength(1)
  })
})

describe('navigation', () => {
  it('marks the current tab and names badges', () => {
    const items = [
      { id: 'today', label: 'Today', href: '#today', icon: Clock, badge: 1 },
      { id: 'week', label: 'Week', href: '#week', icon: Clock },
    ]
    const out = tabBar(items, 'today')
    expect(out).toContain('aria-current="page"')
    expect(out).toContain('aria-label="Today, 1 request waiting"')
    expect(badgeLabel('Today', 2)).toBe('Today, 2 requests waiting')
    expect(sidebar(items, [], 'week')).toContain('side-nav__bottom')
  })
  it('shows minutes on the child Play tab', () => {
    const out = tabBar([{ id: 'play', label: 'Play', href: '#play', icon: Clock, minutes: 24 }], 'learn', 'kid')
    expect(out).toContain('Play · 24 min')
    expect(out).toContain('tab--minutes')
  })
})

describe('design v2 helpers', () => {
  it('draws the jar as a ring whose arc length is the level', () => {
    expect(ringDash(0.5)).toBe('50.00 100')
    expect(ringDash(2)).toBe('100.00 100')
    const svg = jarSvg({ balance: 30, cap: 60 })
    expect(svg).toContain('pathLength="100"')
    expect(svg).toContain('stroke-dasharray="50.00 100"')
    expect(jar({ balance: 34, cap: 60, size: 'results' })).toMatch(/jar__figure"><svg[\s\S]*jar__readout/)
  })
  it('splits stat values into number and unit so they never wrap', () => {
    expect(splitStatValue('40 / 60 min')).toEqual(['40', '/ 60 min'])
    expect(splitStatValue('36 min')).toEqual(['36', 'min'])
    expect(splitStatValue('2 h 15 min')).toEqual(['2 h 15 min', ''])
    expect(splitStatValue(87, '%')).toEqual(['87', '%'])
    expect(stat({ label: 'Earned', value: '40 / 60 min' })).toContain('<span class="stat__unit">/ 60 min</span>')
  })
  it('marks the current onboarding step apart from finished ones', () => {
    const out = stepSegments(3, 2)
    expect(out.match(/segments__seg--done-primary/g)).toHaveLength(1)
    expect(out).toContain('segments__seg--current')
  })
  it('puts the row separator on the text part and adds group footers', () => {
    expect(listRow({ title: 'Maya', href: '#x' })).toContain('class="list-row__main"')
    expect(sectionFooter('Help')).toBe('<span class="section-footer">Help</span>')
  })
})
