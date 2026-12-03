// Vite plugin: after the bundle is written, turn public/sw.js into a versioned, precaching worker.
//
//  - walks dist/ and lists every file the apps can need offline (HTML shells, hashed js/css, fonts, icons, manifests)
//  - derives a build id from the names and contents of those files (identical output -> identical id)
//  - fills the placeholders in dist/sw.js and writes dist/version.json ({ build, builtAt, kill })
//
// Set SW_KILL=1 for a build whose worker must remove itself from every installed device (see public/sw.js).
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const PRECACHE_EXT = /\.(html|js|css|woff2|png|svg|webmanifest|json)$/i
// Never precache the worker itself or its own version file (they are fetched fresh on purpose).
const EXCLUDE = new Set(['sw.js', 'version.json'])

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

/** Directory URLs ('kid/') are served from their index.html on static hosts, so cache both spellings. */
export function listPrecache(distDir) {
  const files = walk(distDir)
    .map((f) => relative(distDir, f).split(sep).join('/'))
    .filter((f) => PRECACHE_EXT.test(f) && !EXCLUDE.has(f))
    .sort()
  const urls = new Set(files)
  for (const f of files) {
    if (f === 'index.html') urls.add('./')
    else if (f.endsWith('/index.html')) urls.add(f.slice(0, -'index.html'.length))
  }
  return { files, urls: [...urls].sort() }
}

export function buildId(distDir, files) {
  const hash = createHash('sha256')
  for (const f of files) {
    hash.update(f)
    hash.update(readFileSync(join(distDir, f)))
  }
  return hash.digest('hex').slice(0, 12)
}

/**
 * Rewrites distDir/sw.js (a copy of public/sw.js with its placeholders) and writes distDir/version.json.
 * Exported so the end-to-end tests can "deploy" a tiny site through exactly the same code.
 */
export function finalizeSw(distDir, { kill = false, builtAt = Date.now() } = {}) {
  const swPath = join(distDir, 'sw.js')
  if (!existsSync(swPath)) return null
  const { files, urls } = listPrecache(distDir)
  const build = buildId(distDir, files)
  const source = readFileSync(swPath, 'utf8')
    .replace('"__BUILD_ID__"', JSON.stringify(build))
    .replace('"__BUILT_AT__"', String(builtAt))
    .replace('"__KILL__"', String(kill))
    .replace('["__PRECACHE__"]', JSON.stringify(urls))
  if (source.includes('__PRECACHE__') || source.includes('__BUILD_ID__')) {
    throw new Error('finalizeSw: placeholders missing from sw.js')
  }
  writeFileSync(swPath, source)
  writeFileSync(join(distDir, 'version.json'), JSON.stringify({ build, builtAt, kill }) + '\n')
  return { build, builtAt, kill, urls }
}

export function swPrecachePlugin() {
  let outDir = 'dist'
  let isBuild = false
  return {
    name: 'minutejar-sw-precache',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = config.build.outDir
      isBuild = config.command === 'build'
    },
    closeBundle() {
      if (isBuild) finalizeSw(outDir, { kill: process.env.SW_KILL === '1' })
    },
  }
}
