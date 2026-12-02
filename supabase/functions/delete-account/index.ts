// POST: permanently deletes the caller's account and everything they own (children, devices, classes, lessons...).
// Grown-ups only: anonymous and device accounts are refused. Needs the project's service role key, which
// Supabase provides to edge functions by default (SUPABASE_SERVICE_ROLE_KEY).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { authenticate } from '../_shared/auth.ts'
import { json, preflight } from '../_shared/cors.ts'

Deno.serve(async (req) => {
  const early = preflight(req)
  if (early) return early

  // Rejects a missing/invalid token (401) and anonymous users (403 not_owner).
  const auth = await authenticate(req)
  if (!auth.ok) return json(req, auth.status, { error: auth.error })
  const userId = auth.caller.user.id

  // Only users with a grown-up profile may delete an account (a kid device never has one).
  const { data: profile, error: profileError } = await auth.caller.client
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle()
  if (profileError) return json(req, 500, { error: 'lookup_failed' })
  if (!profile) return json(req, 403, { error: 'not_owner' })

  // consume_rate requires a grown-up, so it also refuses device accounts.
  const { data: allowed, error: rateError } = await auth.caller.client.rpc('consume_rate', {
    p_bucket: 'delete-account',
    p_limit: 3,
    p_window: '1 hour',
  })
  if (rateError) return json(req, rateError.message === 'not_owner' ? 403 : 500, { error: rateError.message === 'not_owner' ? 'not_owner' : 'rate_check_failed' })
  if (!allowed) return json(req, 429, { error: 'rate_limited' })

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return json(req, 500, { error: 'server_misconfigured' })
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
  if (deleteError) {
    console.error('delete-account failed', deleteError.message)
    return json(req, 500, { error: 'delete_failed' })
  }

  // Rows keyed by user id without a foreign key (best effort; the account itself is already gone).
  await admin.from('rate_events').delete().eq('user_id', userId)
  await admin.from('pair_attempts').delete().eq('user_id', userId)
  return json(req, 200, { ok: true })
})
