import './shared/theme.css'
import { icon } from './shared/art'

const STYLE = `
  .lp { min-height: 100dvh; display: flex; flex-direction: column; }
  .lp-nav { display: flex; align-items: center; height: 64px; padding: 0 var(--space-4); background: var(--color-surface); border-bottom: 1px solid var(--color-border); }
  .lp-brand { display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 1.125rem; }
  .lp-mark { display: grid; place-items: center; width: 32px; height: 32px; border-radius: var(--radius-md); background: var(--color-primary); color: #fff; }
  .lp-main { flex: 1; width: 100%; max-width: 1040px; margin: 0 auto; padding: var(--space-6) var(--space-4) var(--space-7); display: grid; gap: var(--space-6); }
  .lp-hero { display: grid; gap: var(--space-3); max-width: 640px; padding-top: var(--space-5); }
  .lp-eyebrow { font-size: 0.875rem; font-weight: 700; color: var(--color-primary); letter-spacing: 0.04em; text-transform: uppercase; }
  .lp-hero h1 { font-size: 2.25rem; line-height: 1.15; }
  .lp-hero p { font-size: 1.125rem; color: var(--color-text-2); }
  .lp-doors { display: grid; gap: var(--space-4); grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
  .lp-door { display: grid; align-content: start; gap: var(--space-3); color: inherit; text-decoration: none; transition: border-color .15s ease, box-shadow .15s ease; }
  .lp-door:hover { border-color: var(--color-primary); box-shadow: var(--shadow-md); color: inherit; }
  .lp-door h2 { font-size: 1.25rem; }
  .lp-door ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; color: var(--color-text-2); font-size: 0.9375rem; }
  .lp-door li { display: flex; gap: 8px; align-items: flex-start; }
  .lp-door li svg { color: var(--color-success); margin-top: 3px; }
  .lp-go { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; color: var(--color-primary); margin-top: var(--space-2); }
  .lp-go svg { transform: rotate(180deg); }
  .lp-foot { text-align: center; font-size: 0.875rem; color: var(--color-text-2); padding: var(--space-4); border-top: 1px solid var(--color-border); background: var(--color-surface); }
  @media (min-width: 900px) { .lp-hero h1 { font-size: 3rem; } .lp-nav { padding: 0 var(--space-6); } }
`

const points = (items: readonly string[]) =>
  `<ul>${items.map((t) => `<li>${icon('check', 16)}<span>${t}</span></li>`).join('')}</ul>`

const html = `
  <div class="lp">
    <header class="lp-nav"><div class="lp-brand"><span class="lp-mark">${icon('check', 18)}</span>Kid Quest</div></header>
    <main class="lp-main">
      <section class="lp-hero">
        <span class="lp-eyebrow">Learning first, screen time second</span>
        <h1>Students earn screen time by finishing short learning quests.</h1>
        <p>A calm, trustworthy way for parents and teachers to set the rules, share lessons and see progress for elementary students.</p>
      </section>
      <section class="lp-doors" aria-label="Choose your app">
        <a class="card lp-door" href="./parent/">
          <div class="list-icon">${icon('users', 22)}</div>
          <h2>Grown-ups app</h2>
          ${points(['See each student’s progress and recent quests', 'Add time, pause play or set daily limits', 'Write lessons and assign them to students or classes'])}
          <span class="lp-go">Open the Grown-ups app ${icon('back', 18)}</span>
        </a>
        <a class="card lp-door" href="./kid/">
          <div class="list-icon">${icon('star', 22)}</div>
          <h2>Student app</h2>
          ${points(['Finish a quest to earn play time', 'Watch approved videos and play games', 'Works on its own, or linked to a grown-up'])}
          <span class="lp-go">Open the Student app ${icon('back', 18)}</span>
        </a>
      </section>
    </main>
    <footer class="lp-foot">First names or nicknames only. No last names or emails are needed for students.</footer>
  </div>`

const style = document.createElement('style')
style.textContent = STYLE
document.head.append(style)
const root = document.querySelector<HTMLElement>('#app')
if (root) root.innerHTML = html
