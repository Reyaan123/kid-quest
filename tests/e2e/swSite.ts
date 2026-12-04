/**
 * A tiny deployable site for the service worker tests: the real public/sw.js and public/sw-register.js,
 * finalized by the real build code (scripts/build/swPlugin.mjs), served by a plain node http server.
 * "Deploying" a new version rewrites the files in place, exactly like a new GitHub Pages deploy would.
 */
import { copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
// @ts-expect-error plain .mjs build helper without type declarations
import { finalizeSw } from '../../scripts/build/swPlugin.mjs'

export interface DeployOptions {
  /** Build with SW_KILL=1: the worker removes itself from every device that installs it. */
  readonly kill?: boolean
  /** Add a precache entry that does not exist, so the install of this build must fail. */
  readonly brokenPrecache?: boolean
}

export interface TestSite {
  readonly origin: string
  readonly dir: string
  /** Every request path the server saw, in order. */
  readonly hits: string[]
  deploy(version: string, options?: DeployOptions): void
  /** Make the server sit on requests for this path for `ms` before answering (a lie-fi connection). */
  slow(path: string, ms: number): void
  /** Overwrite only version.json (a remote kill without a new worker file). */
  writeVersionFile(contents: object): void
  /** Stop answering at all (a real offline: connection refused), keeping the files. Works in every browser engine. */
  stopServer(): Promise<void>
  close(): Promise<void>
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

const page = (app: 'kid' | 'parent', version: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${app} ${version}</title></head>
<body><h1 id="app">loading</h1>
<script src="../sw-register.js" defer></script>
<script type="module" src="../assets/app-${version}.js"></script>
</body></html>
`

const write = (dir: string, path: string, body: string): void => {
  const full = join(dir, path)
  mkdirSync(join(full, '..'), { recursive: true })
  writeFileSync(full, body)
}

function clearDir(dir: string, keep: ReadonlySet<string>): void {
  for (const sub of ['assets', 'kid', 'parent']) rmSync(join(dir, sub), { recursive: true, force: true })
  for (const f of ['index.html', 'sw.js', 'sw-register.js', 'version.json', 'icon.svg']) if (!keep.has(f)) rmSync(join(dir, f), { force: true })
}

export async function startSite(): Promise<TestSite> {
  const dir = mkdtempSync(join(tmpdir(), 'mj-sw-'))
  const hits: string[] = []
  const delays = new Map<string, number>()
  const handle = (req: IncomingMessage, res: ServerResponse): void => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    hits.push(`${req.method} ${url.pathname}`)
    if (url.pathname.startsWith('/rest/v1/')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end('{"ok":true}')
      return
    }
    let rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '')
    if (rel === '' || rel.endsWith('/') || rel.endsWith('\\')) rel += 'index.html'
    let file = join(dir, rel)
    if (!file.startsWith(dir)) {
      res.writeHead(403).end()
      return
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!existsSync(file)) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found')
      return
    }
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      // GitHub Pages sends max-age=600; the worker must not depend on the browser cache being fresh.
      'cache-control': rel === 'sw.js' ? 'no-cache' : 'max-age=600',
    })
    createReadStream(file).pipe(res)
  }
  const server: Server = createServer((req, res) => {
    const wait = delays.get(new URL(req.url ?? '/', 'http://localhost').pathname)
    if (wait) setTimeout(() => handle(req, res), wait)
    else handle(req, res)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  return {
    origin,
    dir,
    hits,
    deploy(version, options = {}) {
      clearDir(dir, new Set())
      write(dir, 'index.html', `<!doctype html><title>landing ${version}</title><h1>landing ${version}</h1>`)
      write(dir, 'kid/index.html', page('kid', version))
      write(dir, 'parent/index.html', page('parent', version))
      write(dir, `assets/app-${version}.js`, `document.getElementById('app').textContent = document.title\n`)
      write(dir, 'icon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>')
      copyFileSync('public/sw.js', join(dir, 'sw.js'))
      copyFileSync('public/sw-register.js', join(dir, 'sw-register.js'))
      finalizeSw(dir, { kill: options.kill === true, builtAt: Date.now() })
      if (options.brokenPrecache) {
        const sw = readFileSync(join(dir, 'sw.js'), 'utf8')
        writeFileSync(join(dir, 'sw.js'), sw.replace('const PRECACHE = [', 'const PRECACHE = ["assets/does-not-exist.js",'))
      }
    },
    slow(path, ms) {
      delays.set(path, ms)
    },
    writeVersionFile(contents) {
      writeFileSync(join(dir, 'version.json'), JSON.stringify(contents))
    },
    async stopServer() {
      if (!server.listening) return
      server.closeAllConnections()
      await new Promise<void>((done) => server.close(() => done()))
    },
    async close() {
      if (server.listening) {
        server.closeAllConnections()
        await new Promise<void>((done) => server.close(() => done()))
      }
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
