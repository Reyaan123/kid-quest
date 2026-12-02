import { readFileSync } from 'node:fs'

/** Fails fast with a clear message when the backend the flows need is missing. */
export default async function globalSetup(): Promise<void> {
  let env = ''
  try {
    env = readFileSync('.env.local', 'utf8')
  } catch {
    throw new Error('e2e: .env.local is missing. Copy VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY from `npx supabase status`.')
  }
  const url = /^VITE_SUPABASE_URL=(.+)$/m.exec(env)?.[1]?.trim()
  if (!url || !/^VITE_SUPABASE_ANON_KEY=.+$/m.test(env)) {
    throw new Error('e2e: .env.local must define VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  }
  try {
    const res = await fetch(`${url}/auth/v1/health`, { signal: AbortSignal.timeout(5000) })
    if (res.status >= 500) throw new Error(`HTTP ${res.status}`)
  } catch (err) {
    throw new Error(`e2e: local Supabase is not reachable at ${url} (${String(err)}). Run \`npm run db:start\`.`)
  }
}
