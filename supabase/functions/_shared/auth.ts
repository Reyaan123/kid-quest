import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2'

export interface Caller {
  readonly client: SupabaseClient
  readonly user: User
}

export type AuthResult = { readonly ok: true; readonly caller: Caller } | { readonly ok: false; readonly status: number; readonly error: string }

/**
 * A Supabase client that acts as the caller (their JWT, so RLS applies).
 * Anonymous kid devices are rejected: these functions are for grown-ups.
 */
export async function authenticate(req: Request): Promise<AuthResult> {
  const header = req.headers.get('Authorization')
  if (!header?.startsWith('Bearer ')) return { ok: false, status: 401, error: 'unauthorized' }
  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !anonKey) return { ok: false, status: 500, error: 'server_misconfigured' }

  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: header } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.auth.getUser(header.slice('Bearer '.length))
  if (error || !data.user) return { ok: false, status: 401, error: 'unauthorized' }
  if (data.user.is_anonymous) return { ok: false, status: 403, error: 'not_owner' }
  return { ok: true, caller: { client, user: data.user } }
}
