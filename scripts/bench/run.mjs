// `npm run bench`: every quality gate in order, stop on the first failure, print a PASS/FAIL scoreboard.
//   npm run bench                      stop at the first failing gate (remaining gates show SKIP)
//   npm run bench -- --keep-going      run every gate regardless (use this to get a full baseline)
import { spawnSync } from 'node:child_process'

const KEEP_GOING = process.argv.includes('--keep-going') || process.env.BENCH_KEEP_GOING === '1'

const GATES = [
  { name: 'build (tsc + vite)', script: 'build' },
  { name: 'unit tests', script: 'test' },
  { name: 'edge-function tests', script: 'test:functions' },
  { name: 'db tests (pgTAP)', script: 'db:test' },
  { name: 'e2e flows', script: 'e2e' },
  { name: 'accessibility (axe)', script: 'a11y' },
  { name: 'lighthouse', script: 'lighthouse' },
  { name: 'bundle budget', script: 'budget' },
]

const results = []
let stopped = false
for (const gate of GATES) {
  if (stopped) {
    results.push({ ...gate, status: 'SKIP', seconds: 0 })
    continue
  }
  console.log(`\n${'='.repeat(70)}\n> ${gate.name}  (npm run ${gate.script})\n${'='.repeat(70)}`)
  const started = Date.now()
  const run = spawnSync('npm', ['run', gate.script], { stdio: 'inherit', shell: true })
  const ok = run.status === 0
  results.push({ ...gate, status: ok ? 'PASS' : 'FAIL', seconds: (Date.now() - started) / 1000 })
  if (!ok && !KEEP_GOING) stopped = true
}

console.log(`\n${'='.repeat(70)}\nBENCH SCOREBOARD\n${'='.repeat(70)}`)
for (const r of results) console.log(`  ${r.status.padEnd(5)} ${r.name.padEnd(24)} ${r.status === 'SKIP' ? '' : `${r.seconds.toFixed(1)}s`}`)
const failed = results.filter((r) => r.status === 'FAIL')
const verdict = failed.length === 0 && !stopped ? 'PASS' : 'FAIL'
console.log(`\nOVERALL: ${verdict}${failed.length ? ` (${failed.map((f) => f.name).join(', ')})` : ''}\n`)
process.exit(verdict === 'PASS' ? 0 : 1)
