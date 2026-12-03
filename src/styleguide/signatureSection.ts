import { Moon, RotateCw, icon } from '../shared/icons'
import { sound, type SoundName } from '../shared/sound'
import {
  animateJar, answerChoices, bindChoices, bindRadioGroup, button, chipChoices, clearFeedback, codeDisplay, confirmSheet,
  correctHeadline, feedbackRegion, jar, jarChip, markAnswer, openSheet, requestCard, resolveRequestCard, segmented,
  setRequestBusy, showFeedback, showToast, streakRow, updateJarChip, wrongHeadline,
} from '../shared/ui'
import { demo, grid, onAction, sub, type SectionDef } from './kit'

function jars(): string {
  return sub(
    'The time jar',
    grid(
      [
        demo('home · 112 pt ring (144 on tablet), readout beside', `<div data-sg-jar>${jar({ balance: 24, cap: 60, withCap: true })}</div>` + button({ label: 'Add 10 min', attrs: { 'data-sg': 'fill' } }), true),
        demo('results · 176 pt ring, number inside', jar({ balance: 34, cap: 60, size: 'results' }), true),
        demo('empty · track only', jar({ balance: 0, cap: 60 }), true),
        demo('over the cap · full ring + extra chip', jar({ balance: 75, cap: 60 }), true),
        demo('under a minute · seconds', jar({ balance: 0.7, cap: 60, seconds: 42 }), true),
        demo('compact · 40 pt ring (Today)', `<div class="row" style="--row-gap:var(--s-3)">${jar({ balance: 24, cap: 60, size: 'compact' })}<span class="t-stat-lg">24 min</span><span class="t-small ink-2">in the jar</span></div>`, true),
      ],
      true,
    ),
  )
}

function chips(): string {
  return sub(
    'Jar chip',
    grid([
      demo('countdown · rounded, tabular', jarChip(24 * 60, 60)),
      demo('60 s and under · amber, announced once', jarChip(48, 60)),
      demo('live (tap to start a 70 s countdown)', `<span data-sg-chip>${jarChip(70, 60)}</span>` + button({ label: 'Start', size: 'S', attrs: { 'data-sg': 'countdown' } })),
    ]),
  )
}

function quiz(): string {
  return sub(
    'Answer choices and feedback',
    grid(
      [
        demo(
          'grid layout · numbers, keys 1-4 (tap to answer)',
          `<div data-sg-quiz="grid"><p class="sg-prompt" id="sg-p1">52 − 17 = ?</p>${answerChoices({ promptId: 'sg-p1', items: [{ text: '45' }, { text: '35' }, { text: '25' }, { text: '39' }] })}</div>` +
            button({ label: 'Reset', variant: 'quiet', icon: RotateCw, attrs: { 'data-sg': 'quiz-reset' } }),
          true,
        ),
        demo(
          'stack layout · text answers',
          `<div data-sg-quiz="stack"><p class="sg-prompt" id="sg-p2">Where did the seed sit?</p>${answerChoices({ promptId: 'sg-p2', items: [{ text: 'On the windowsill' }, { text: 'In the garden' }, { text: 'Under the bed' }] })}</div>`,
          true,
        ),
      ],
      true,
    ) + `<div data-sg-feedback>${feedbackRegion('sg-feedback')}</div>`,
  )
}

const REQUEST = { childName: 'Maya', avatar: 'blue' as const, reason: 'To finish my video', context: 'Played 45 min today · Earned 60 of 60 · 3 sets', expiresInMs: 8 * 60_000 }

function requests(): string {
  return sub(
    'Request approval card',
    grid(
      [
        demo('asks for 10 · No gray, Give 5 tinted, Give 10 filled', `<div data-sg-requests>${requestCard({ ...REQUEST, id: 'a', minutes: 10 })}</div>`, true),
        demo('asks for 5', requestCard({ ...REQUEST, id: 'b', minutes: 5, childName: 'Theo', avatar: 'teal', reason: "It's the weekend" }), true),
      ],
      true,
    ),
  )
}

function misc(): string {
  const week = ['done', 'done', 'done', 'missed', 'today', 'future', 'future'] as const
  const bedtime = `<div class="sg-night" style="--focus:var(--night-focus)"><div class="stack" style="--stack-gap:var(--s-3)"><span style="color:var(--night-ink-2)">${icon(Moon, { size: 40 })}</span><p class="k-title" style="color:var(--night-ink)">It’s bedtime</p><p class="k-body" style="color:var(--night-ink-2)">Minute Jar opens again at 7:00 am.</p></div></div>`
  return sub(
    'Streak, codes, bedtime',
    grid(
      [
        demo('streak row · done, missed, today, future', `<p class="k-row" style="margin-bottom:var(--s-3)">3 days in a row</p>${streakRow(3, [...week])}`, true),
        demo('code display · read aloud in two groups', codeDisplay('K7MP2QXR', `<span>Expires in 14:32</span>${button({ label: 'New code', size: 'S' })}`), true),
        demo('bedtime colours · white focus ring', bedtime, true),
      ],
      true,
    ),
  )
}

function overlays(): string {
  return sub(
    'Sheets, dialogs and toasts',
    grid([
      demo('bottom sheet on phone, dialog at 768 and up', button({ label: 'Ask for more time', attrs: { 'data-sg': 'sheet' } })),
      demo('confirm sheet · destructive', button({ label: 'Unlink device', variant: 'danger-quiet', attrs: { 'data-sg': 'confirm' } })),
      demo('not dismissible (time’s up)', button({ label: 'Show time’s up', attrs: { 'data-sg': 'locked' } })),
      demo('toast · 4 s', button({ label: 'Show toast', attrs: { 'data-sg': 'toast' } })),
      demo('toast with action · 8 s', button({ label: 'Remove video', attrs: { 'data-sg': 'toast-undo' } })),
    ]),
  )
}

const SOUNDS: SoundName[] = ['correct', 'wrong', 'streak3', 'pass', 'noPass', 'approved', 'warn', 'timeUp', 'flip', 'match', 'solved']

function sounds(): string {
  const btns = SOUNDS.map((s) => button({ label: s, size: 'S', attrs: { 'data-sg': 'sound', 'data-sound': s } })).join('')
  return sub('Sounds (child app only; switch to Child above)', `<div class="btn-row">${btns}</div><p class="t-small ink-3" style="margin-top:var(--s-2)">Synthesized with WebAudio. Silent in the parent app, when muted, when the tab is hidden and while a video plays.</p>`)
}

function askSheetBody(): string {
  return (
    `<div class="field"><span class="field__label" id="sg-amt">How many minutes?</span>${segmented({ labelledBy: 'sg-amt', value: '10', options: ['5', '10', '15'].map((v) => ({ value: v, label: v })) })}</div>` +
    `<div class="field"><span class="field__label" id="sg-reason">Why?</span>${chipChoices({ labelledBy: 'sg-reason', value: '', stack: true, options: [{ value: 'video', label: 'To finish my video' }, { value: 'game', label: 'To finish my game' }, { value: 'weekend', label: "It's the weekend" }, { value: 'friend', label: "I'm with a friend" }, { value: 'other', label: 'Something else' }] })}</div>` +
    `<div class="sheet__actions">${button({ label: 'Send to Alex', variant: 'primary', size: 'L', block: true, disabled: true, attrs: { 'data-sg': 'send' } })}</div>`
  )
}

function bindQuiz(root: HTMLElement): void {
  const region = root.querySelector<HTMLElement>('#sg-feedback')
  root.querySelectorAll<HTMLElement>('[data-sg-quiz]').forEach((wrap) => {
    const group = wrap.querySelector<HTMLElement>('.choices')
    if (!group || !region) return
    const correct = wrap.dataset.sgQuiz === 'grid' ? 1 : 0
    bindChoices(group, (i) => {
      markAnswer(group, i, correct, 'sg-feedback')
      const right = i === correct
      sound.play(right ? 'correct' : 'wrong')
      const answer = group.querySelector(`[data-choice="${correct}"]`)?.textContent ?? ''
      const next = showFeedback(region, {
        right,
        headline: right ? correctHeadline(0, 1, wrap.dataset.sgQuiz === 'grid' ? '52 − 17 = 35' : answer) : wrongHeadline(answer),
        explanation: 'You can’t take 7 from 2, so trade a ten: 12 − 7 = 5, then 4 − 1 = 3.',
        nextLabel: 'Next',
      })
      next?.addEventListener('click', () => clearFeedback(region), { once: true })
    })
  })
}

export const signatureSection: SectionDef = {
  id: 'signature',
  title: 'Signature components',
  lede: 'The jar is an activity ring in minutes amber. The question and the parent’s decision are the other loud things on screen.',
  render: () => jars() + chips() + quiz() + requests() + misc() + overlays() + sounds(),
  bind: (root) => {
    bindQuiz(root)
    onAction(root, 'quiz-reset', () => window.dispatchEvent(new Event('sg:rerender')))
    let level = 24
    onAction(root, 'fill', () => {
      const target = root.querySelector<HTMLElement>('[data-sg-jar] .jar')
      if (!target) return
      const from = level
      level = level >= 60 ? 0 : Math.min(60, level + 10)
      void animateJar(target, { from, to: level, cap: 60, onTick: (i) => sound.tick(i) })
    })
    let countdown = 0
    onAction(root, 'countdown', () => {
      const chip = root.querySelector<HTMLElement>('[data-sg-chip] .jar-chip')
      if (!chip) return
      window.clearInterval(countdown)
      let s = 70
      const timer = window.setInterval(() => {
        if (!chip.isConnected) return window.clearInterval(timer)
        s -= 1
        updateJarChip(chip, s, 60)
        if (s === 60) sound.play('warn')
        if (s <= 0) {
          window.clearInterval(timer)
          sound.play('timeUp')
        }
      }, 1000)
      countdown = timer
    })
    root.querySelector('[data-sg-requests]')?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-give]')
      const card = btn?.closest<HTMLElement>('.request')
      if (!btn || !card || btn.getAttribute('aria-disabled') === 'true') return
      setRequestBusy(card, btn)
      const give = Number(btn.dataset.give)
      window.setTimeout(() => void resolveRequestCard(card, give ? `Gave Maya ${give} minutes.` : 'Told Maya not this time.', give > 0), 600)
    })
    onAction(root, 'sheet', () => {
      const ctl = openSheet({ title: 'Ask Alex for more time', body: askSheetBody() })
      ctl.body.querySelectorAll<HTMLElement>('[role="radiogroup"]').forEach((g, i) =>
        bindRadioGroup(g, () => {
          if (i === 1) ctl.body.querySelector('[data-sg="send"]')?.removeAttribute('aria-disabled')
        }),
      )
    })
    onAction(root, 'confirm', async () => {
      const yes = await confirmSheet({ title: 'Unlink this device?', line: 'You’ll need a new code to link it again.', confirmLabel: 'Unlink', destructive: true })
      showToast(yes ? 'Unlinked Maya’s iPad.' : 'Kept Maya’s iPad linked.')
    })
    onAction(root, 'locked', () => {
      const ctl = openSheet({
        title: 'Your jar is empty',
        dismissible: false,
        body: `<p class="sheet__line">Practice to add more minutes.</p><div class="btn-stack sheet__actions">${button({ label: 'Practice', variant: 'primary', size: 'L', block: true, attrs: { 'data-sg': 'end' } })}${button({ label: 'Ask for more time', variant: 'gray', size: 'L', block: true, attrs: { 'data-sg': 'end' } })}</div>`,
      })
      ctl.body.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-sg="end"]')) void ctl.close()
      })
    })
    onAction(root, 'toast', () => showToast('Added 10 minutes for Theo.'))
    onAction(root, 'toast-undo', () => showToast('Removed “How Volcanoes Work”.', { action: { label: 'Undo', onClick: () => showToast('Restored “How Volcanoes Work”.') } }))
    onAction(root, 'sound', (el) => sound.play(el.dataset.sound as SoundName))
  },
}
