#!/usr/bin/env node
/**
 * Re-checks every video in src/logic/videoLibrary.ts against YouTube oEmbed (PRODUCT 15):
 *   - HTTP 200 (the video exists and its owner allows embedding),
 *   - `author_name` equals the entry's `channel`,
 *   - every word of the entry's short `title` appears in the real YouTube title.
 * Exits 1 on any failure, so it can gate CI. With no network at all it exits 2 with a warning,
 * unless --strict is passed (then 1).
 *
 * Usage: node scripts/verify-videos.mjs [--strict] [--json]
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const LIBRARY_FILE = resolve(ROOT, 'src/logic/videoLibrary.ts')
const OEMBED = 'https://www.youtube.com/oembed?format=json&url='
const TIMEOUT_MS = 10_000
const CONCURRENCY = 6
const strict = process.argv.includes('--strict')
const asJson = process.argv.includes('--json')

/** Reads `v('id', 'title', 'channel', 'category', [bands], minutes)` lines from the TS source. */
export function parseLibrary(source) {
  const str = String.raw`'((?:[^'\\]|\\.)*)'`
  const line = new RegExp(String.raw`^\s*v\(${str},\s*${str},\s*${str},\s*${str},\s*\[([\d,\s]+)\],\s*(\d+)\),?\s*$`)
  const unescape = (s) => s.replace(/\\(.)/g, '$1')
  return source
    .split(/\r?\n/)
    .map((l) => line.exec(l))
    .filter(Boolean)
    .map((m) => ({ id: unescape(m[1]), title: unescape(m[2]), channel: unescape(m[3]), category: unescape(m[4]), bands: m[5].split(',').map(Number), minutes: Number(m[6]) }))
}

const words = (s) =>
  s
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

/** Every word of the short title is a word of the real title. */
export function titleMatches(short, real) {
  const have = new Set(words(real))
  return words(short).every((w) => have.has(w))
}

const TRANSIENT = (status) => status === 429 || status >= 500
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function fetchOnce(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': 'video-library-check/1.0' } })
    return { status: res.status, data: res.status === 200 ? await res.json() : null }
  } finally {
    clearTimeout(timer)
  }
}

async function check(entry) {
  const url = OEMBED + encodeURIComponent('https://www.youtube.com/watch?v=' + entry.id)
  let last = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      last = await fetchOnce(url)
      if (!TRANSIENT(last.status)) break
    } catch (err) {
      last = { error: err?.name === 'AbortError' ? 'timeout' : String(err?.message ?? err) }
    }
    await sleep(800 * 2 ** attempt)
  }
  if (last?.error) return { ...entry, ok: false, network: true, problem: 'request failed: ' + last.error }
  if (TRANSIENT(last.status)) return { ...entry, ok: false, network: true, problem: 'oEmbed HTTP ' + last.status + ' (YouTube busy; try again)' }
  if (last.status !== 200) return { ...entry, ok: false, problem: 'oEmbed HTTP ' + last.status + ' (missing, private or not embeddable)' }
  const data = last.data
  const problems = []
  if (data.author_name !== entry.channel) problems.push('channel is "' + data.author_name + '", expected "' + entry.channel + '"')
  if (!titleMatches(entry.title, data.title ?? '')) problems.push('title "' + data.title + '" does not contain "' + entry.title + '"')
  return { ...entry, ok: problems.length === 0, realTitle: data.title, author: data.author_name, problem: problems.join('; ') || undefined }
}

/** Human lines go to stdout, unless --json owns stdout; then they go to stderr. */
const say = (line) => (asJson ? console.error(line) : console.log(line))

async function main() {
  const source = readFileSync(LIBRARY_FILE, 'utf8')
  const entries = parseLibrary(source)
  const declared = (source.match(/^\s*v\(/gm) ?? []).length
  if (entries.length === 0 || entries.length !== declared) {
    console.error('verify-videos: parsed ' + entries.length + ' of ' + declared + ' v(...) entries in src/logic/videoLibrary.ts (keep one entry per line)')
    return 1
  }
  const ids = entries.map((e) => e.id)
  const dupes = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]
  const results = []
  for (let i = 0; i < entries.length; i += CONCURRENCY) results.push(...(await Promise.all(entries.slice(i, i + CONCURRENCY).map(check))))
  const failed = results.filter((r) => !r.ok)
  if (asJson) console.log(JSON.stringify(results, null, 2))
  else for (const r of results) console.log((r.ok ? 'ok   ' : 'FAIL ') + r.id + '  ' + r.channel.padEnd(18) + ' ' + r.title + (r.ok ? '' : '  -> ' + r.problem))
  if (dupes.length) console.error('verify-videos: duplicate ids: ' + dupes.join(', '))
  if (failed.length > 0 && failed.length === results.length && failed.every((r) => r.network)) {
    console.warn('verify-videos: could not reach YouTube for any of ' + failed.length + ' videos (offline?).')
    return strict ? 1 : 2
  }
  say('verify-videos: ' + (results.length - failed.length) + '/' + results.length + ' verified' + (dupes.length ? ', duplicate ids found' : '') + '.')
  return failed.length > 0 || dupes.length > 0 ? 1 : 0
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href.toLowerCase() === import.meta.url.toLowerCase()) process.exitCode = await main()
