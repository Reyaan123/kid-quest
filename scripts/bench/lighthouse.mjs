// Lighthouse gate: mobile emulation against the production build served by `vite preview`.
// Uses Playwright's Chromium so no system Chrome is needed. Reports go to bench-reports/ (git-ignored).
//
//   npm run build && npm run lighthouse
//
// Env: LH_RUNS (runs per page, median score is used; default 3), LH_PORT (default 4199),
//      LH_MIN_<CATEGORY> (threshold override), LH_STRICT=1 (95/95/95/90 lab targets).
// A page Lighthouse cannot score (e.g. NO_FCP, nothing painted) is reported as FAIL (no score), never a crash.
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { launch } from 'chrome-launcher'
import lighthouse from 'lighthouse'
import { preview } from 'vite'

const PORT = Number(process.env.LH_PORT ?? 4199)
const RUNS = Math.max(1, Number(process.env.LH_RUNS ?? 3))
const PAGES = ['/', '/kid/', '/parent/']
// Realistic gates for a mobile, slow-4G, 4x-CPU run on a shared CI runner (scores swing a few points there).
// Override per category with LH_MIN_PERFORMANCE etc. Set LH_STRICT=1 to restore the 95/95/95/90 lab targets.
const STRICT = process.env.LH_STRICT === '1'
const envMin = (key, fallback) => Number(process.env[`LH_MIN_${key.toUpperCase().replace('-', '_')}`] ?? fallback)
const THRESHOLDS = {
  performance: envMin('performance', STRICT ? 95 : 85),
  accessibility: envMin('accessibility', 95),
  'best-practices': envMin('best-practices', STRICT ? 95 : 90),
  seo: envMin('seo', 90),
}
const OUT_DIR = resolve('bench-reports')

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

async function runOnce(url, chromePath) {
  const chrome = await launch({
    chromePath,
    chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  })
  try {
    // Default Lighthouse config = mobile emulation (Moto G Power, slow 4G, 4x CPU) with simulated throttling.
    const result = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: Object.keys(THRESHOLDS) })
    if (!result || result.lhr.runtimeError) throw new Error(result?.lhr.runtimeError?.message ?? 'lighthouse returned nothing')
    return result.lhr
  } finally {
    await chrome.kill()
  }
}

/** True when the binary can actually start (a present-but-broken Chrome, e.g. missing side-by-side config, is skipped). */
const canRun = (bin) => existsSync(bin) && spawnSync(bin, ['--version'], { timeout: 15000 }).status === 0

/** Playwright's Chromium first; its headless-shell build (same engine) is the fallback when the full build cannot start. */
function resolveChrome() {
  const full = chromium.executablePath()
  const root = dirname(dirname(dirname(full))) // .../ms-playwright
  const shells = existsSync(root)
    ? readdirSync(root)
        .filter((d) => d.startsWith('chromium_headless_shell-'))
        .flatMap((d) => {
          const inner = join(root, d)
          return readdirSync(inner).map((sub) => join(inner, sub, process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell'))
        })
    : []
  const candidates = [process.env.CHROME_PATH, full, ...shells].filter(Boolean)
  return candidates.find(canRun) ?? null
}

async function main() {
  if (!existsSync(resolve('dist/index.html'))) {
    console.error('lighthouse: dist/ not found. Run `npm run build` first.')
    return 2
  }
  const chromePath = resolveChrome()
  if (!chromePath) {
    console.error('lighthouse: no runnable Chromium found. Run `npx playwright install chromium` (or set CHROME_PATH).')
    return 2
  }
  console.log(`lighthouse: using ${chromePath}`)
  mkdirSync(OUT_DIR, { recursive: true })
  const server = await preview({ preview: { port: PORT, strictPort: true, host: '127.0.0.1', open: false }, logLevel: 'error' })
  const base = `http://127.0.0.1:${PORT}`
  const rows = []
  try {
    for (const path of PAGES) {
      const runs = []
      let runError = null
      for (let i = 0; i < RUNS; i++) {
        let lhr
        try {
          lhr = await runOnce(`${base}${path}`, chromePath)
        } catch (err) {
          // NO_FCP and friends: the page painted nothing. Report it as a failed page, keep auditing the others.
          runError = err instanceof Error ? err.message : String(err)
          console.error(`lighthouse: ${path} run ${i + 1} failed: ${runError}`)
          continue
        }
        runs.push(lhr)
        const slug = path === '/' ? 'landing' : path.replaceAll('/', '')
        writeFileSync(resolve(OUT_DIR, `lighthouse-${slug}-run${i + 1}.json`), JSON.stringify(lhr, null, 2))
      }
      if (runs.length === 0) {
        rows.push({ path, scores: null, runs, error: runError })
        continue
      }
      const scores = {}
      for (const key of Object.keys(THRESHOLDS)) scores[key] = Math.round(median(runs.map((r) => (r.categories[key]?.score ?? 0) * 100)))
      rows.push({ path, scores, runs })
    }
  } finally {
    await server.close()
  }

  const cols = Object.keys(THRESHOLDS)
  console.log(`\nLighthouse (mobile, median of ${RUNS}) thresholds: ${cols.map((c) => `${c}>=${THRESHOLDS[c]}`).join(', ')}\n`)
  console.log('page'.padEnd(10), ...cols.map((c) => c.padStart(15)), '  result')
  let failed = false
  const failures = []
  for (const row of rows) {
    if (!row.scores) {
      failed = true
      failures.push(`${row.path} produced no score: ${row.error}`)
      console.log(row.path.padEnd(10), ...cols.map(() => 'n/a'.padStart(15)), '  FAIL (no score)')
      continue
    }
    const bad = cols.filter((c) => row.scores[c] < THRESHOLDS[c])
    failed ||= bad.length > 0
    for (const c of bad) failures.push(`${row.path} ${c}=${row.scores[c]} (< ${THRESHOLDS[c]})`)
    console.log(row.path.padEnd(10), ...cols.map((c) => String(row.scores[c]).padStart(15)), bad.length ? '  FAIL' : '  PASS')
  }
  if (failures.length) {
    console.log('\nBelow threshold:')
    for (const f of failures) console.log(`  ${f}`)
    // Name the failing audits of the first run so the cause is visible without opening the JSON.
    for (const row of rows.filter((r) => r.scores)) {
      const lhr = row.runs[0]
      for (const c of cols.filter((k) => row.scores[k] < THRESHOLDS[k])) {
        const weak = (lhr.categories[c]?.auditRefs ?? [])
          .map((ref) => lhr.audits[ref.id])
          .filter((a) => a && a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== 'informative' && a.scoreDisplayMode !== 'notApplicable')
          .slice(0, 5)
          .map((a) => a.title)
        if (weak.length) console.log(`  ${row.path} ${c}: ${weak.join(' | ')}`)
      }
    }
  }
  writeFileSync(resolve(OUT_DIR, 'lighthouse-summary.json'), JSON.stringify(rows.map(({ path, scores, error }) => ({ path, scores, error: error ?? null })), null, 2))
  console.log(failed ? '\nlighthouse: FAIL' : '\nlighthouse: PASS')
  return failed ? 1 : 0
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err)
    process.exit(2)
  },
)
