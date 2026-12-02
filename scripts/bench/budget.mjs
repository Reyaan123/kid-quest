// Bundle budget: gzip the JS + CSS each page loads (shared chunks included) and fail above 150 KB.
// Run after `npm run build`. Pages are discovered from dist/**/index.html.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST = resolve(process.env.DIST_DIR ?? 'dist')
const LIMIT_KB = Number(process.env.BUDGET_KB ?? 150)
const KB = 1024

if (!existsSync(DIST)) {
  console.error(`budget: ${DIST} not found. Run \`npm run build\` first.`)
  process.exit(2)
}

const pagesIn = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return pagesIn(full)
    return name === 'index.html' ? [full] : []
  })

const isLocal = (ref) => !/^(?:[a-z]+:)?\/\//i.test(ref) && !ref.startsWith('data:')
const clean = (ref) => ref.split(/[?#]/)[0]

/** Local asset URL -> file path. Handles relative (./x, ../x) and root-absolute (/x) URLs. */
const toFile = (ref, fromFile) => (ref.startsWith('/') ? join(DIST, ref) : resolve(dirname(fromFile), ref))

/** JS/CSS referenced by an HTML file via <script src>, <link rel=stylesheet|modulepreload>. */
function htmlAssets(htmlFile) {
  const html = readFileSync(htmlFile, 'utf8')
  const refs = []
  for (const m of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) refs.push(m[1])
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0]
    const rel = /\brel=["']([^"']+)["']/i.exec(tag)?.[1] ?? ''
    const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1]
    if (href && /stylesheet|modulepreload/i.test(rel)) refs.push(href)
  }
  return refs.filter(isLocal).map((r) => toFile(clean(r), htmlFile))
}

/** Static imports of a JS chunk (dynamic import() is lazy, so it is not part of the initial load). */
function staticImports(jsFile) {
  const code = readFileSync(jsFile, 'utf8')
  const out = []
  for (const m of code.matchAll(/(?:^|[;{}\s])(?:import|export)\s*(?:[^"'()]*?\sfrom\s*)?["']([^"']+\.js)["']/g)) out.push(m[1])
  return out.filter((r) => isLocal(r) && (r.startsWith('.') || r.startsWith('/'))).map((r) => toFile(clean(r), jsFile))
}

function closure(htmlFile) {
  const seen = new Set()
  const walk = (file) => {
    if (seen.has(file) || !existsSync(file)) return
    seen.add(file)
    if (file.endsWith('.js')) staticImports(file).forEach(walk)
  }
  htmlAssets(htmlFile).forEach(walk)
  return [...seen].filter((f) => /\.(js|css)$/.test(f))
}

const gz = (file) => gzipSync(readFileSync(file), { level: 9 }).length

const rows = pagesIn(DIST)
  .sort()
  .map((htmlFile) => {
    const files = closure(htmlFile)
    const js = files.filter((f) => f.endsWith('.js')).reduce((n, f) => n + gz(f), 0)
    const css = files.filter((f) => f.endsWith('.css')).reduce((n, f) => n + gz(f), 0)
    const rel = relative(DIST, dirname(htmlFile)).split(sep).join("/")
    const page = rel ? `/${rel}/` : "/"
    return { page, files: files.length, js, css, total: js + css }
  })

if (rows.length === 0) {
  console.error('budget: no HTML pages found in dist/')
  process.exit(2)
}

const fmt = (n) => `${(n / KB).toFixed(1)} KB`
console.log(`\nBundle budget (gzip, JS + CSS per page, limit ${LIMIT_KB} KB)\n`)
console.log('page'.padEnd(12), 'files'.padStart(5), 'js'.padStart(10), 'css'.padStart(10), 'total'.padStart(10), '  result')
let failed = false
for (const r of rows) {
  const ok = r.total <= LIMIT_KB * KB
  failed ||= !ok
  console.log(r.page.padEnd(12), String(r.files).padStart(5), fmt(r.js).padStart(10), fmt(r.css).padStart(10), fmt(r.total).padStart(10), ok ? '  PASS' : '  FAIL')
}
console.log(failed ? `\nbudget: FAIL (a page is over ${LIMIT_KB} KB gzipped)` : '\nbudget: PASS')
process.exit(failed ? 1 : 0)
