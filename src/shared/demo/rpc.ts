/** `rpc(name, args)`: the RPC contract of docs/overhaul/API.md, with PostgREST's argument matching. */
import type { Ctx } from './access'
import type { Args } from './args'
import { activityFeed, childInsights, todayOverview, weeklySummary } from './readModels'
import { awardQuest, cancelRequest, kidState, pairDevice, requestTime, spendTime, startQuest, unpairSelf } from './rpcKid'
import {
  acceptInvite, createInvite, exportFamily, leaveFamily, listFamily, removeMember, revokeInvite, serverFeatures, setMemberRole,
} from './rpcFamily'
import {
  addBonus, adjustJar, classRoster, consumeAiCall, consumeRate, createPairingCode, decideRequest, joinClass, listRequests,
  renameDevice, setPause,
} from './rpcParent'
import { deletePushSubscription, savePushSubscription } from './rpcPush'
import { DbError, type Json } from './types'

interface RpcDef {
  readonly required: readonly string[]
  readonly optional: readonly string[]
  readonly run: (ctx: Ctx, args: Args) => Json
}

const def = (required: readonly string[], optional: readonly string[], run: RpcDef['run']): RpcDef => ({ required, optional, run })

export const RPCS: Readonly<Record<string, RpcDef>> = {
  // kid device
  kid_state: def([], [], (ctx) => kidState(ctx)),
  start_quest: def(['p_subject'], ['p_lesson'], startQuest),
  award_quest: def(['p_quest', 'p_correct'], ['p_detail'], awardQuest),
  spend_time: def(['p_seconds', 'p_batch'], ['p_kind', 'p_ref', 'p_at'], spendTime),
  request_time: def(['p_minutes', 'p_reason'], [], requestTime),
  cancel_request: def(['p_id'], [], cancelRequest),
  pair_device: def(['p_code'], ['p_label'], pairDevice),
  unpair_self: def([], [], (ctx) => unpairSelf(ctx)),
  // grown-up
  today_overview: def([], [], (ctx) => todayOverview(ctx)),
  list_requests: def([], ['p_days'], listRequests),
  activity_feed: def([], ['p_child', 'p_day'], activityFeed),
  weekly_summary: def(['p_child', 'p_week_start'], [], weeklySummary),
  child_insights: def(['p_child'], [], childInsights),
  decide_request: def(['p_id', 'p_approve'], ['p_minutes', 'p_note'], decideRequest),
  set_pause: def(['p_child', 'p_mode'], [], setPause),
  add_bonus: def(['p_child', 'p_minutes'], [], addBonus),
  adjust_jar: def(['p_child', 'p_minutes'], ['p_reason'], adjustJar),
  rename_device: def(['p_user', 'p_label'], [], renameDevice),
  create_invite: def(['p_role'], [], createInvite),
  set_member_role: def(['p_family', 'p_user', 'p_role'], [], setMemberRole),
  save_push_subscription: def(['p_endpoint', 'p_p256dh', 'p_auth'], [], savePushSubscription),
  delete_push_subscription: def(['p_endpoint'], [], deletePushSubscription),
  accept_invite: def(['p_code'], [], acceptInvite),
  list_family: def([], [], (ctx) => listFamily(ctx)),
  remove_member: def(['p_member'], [], removeMember),
  leave_family: def(['p_owner'], [], leaveFamily),
  revoke_invite: def(['p_code'], [], revokeInvite),
  export_family: def([], [], (ctx) => exportFamily(ctx)),
  server_features: def([], [], () => serverFeatures()),
  create_pairing_code: def(['p_child'], [], createPairingCode),
  join_class: def(['p_code', 'p_child'], [], joinClass),
  class_roster: def(['p_class'], [], classRoster),
  consume_rate: def(['p_bucket', 'p_limit', 'p_window'], [], consumeRate),
  consume_ai_call: def([], ['p_limit', 'p_global_limit'], consumeAiCall),
}

/** Functions that exist in the database but are not callable by clients (execute revoked). */
const INTERNAL = new Set([
  'play_state', 'play_state_at', 'family_tz', 'family_day', 'log_activity', 'streak_days_at', 'child_today', 'week_totals',
  'expire_requests', 'expire_my_requests', 'finish_expired_pause', 'activity_json', 'request_json', 'device_child',
  'require_grownup', 'record_pair_failure', 'assert_not_rate_limited', 'iso_ts', 'local_day_start', 'jsonb_flatten',
  'jsonb_diff_flat', 'cap_changes', 'handle_new_user', 'block_device_upgrade', 'children_audit', 'devices_after_delete',
  'roll_day', 'resolve_expired_requests', 'child_role', 'child_access_ok', 'assert_child_access', 'visible_child_ids',
  'spend_time_core', 'kid_state_core', 'device_hit', 'purge_expired',
])

export function callRpc(ctx: Ctx, name: string, args: Args): Json {
  if (INTERNAL.has(name)) throw new DbError('42501', `permission denied for function ${name}`)
  const rpc = RPCS[name]
  const keys = Object.keys(args)
  if (!rpc || !rpc.required.every((k) => keys.includes(k)) || !keys.every((k) => rpc.required.includes(k) || rpc.optional.includes(k))) {
    const hint = rpc ? `Expected parameters (${[...rpc.required, ...rpc.optional].join(', ')}).` : null
    throw Object.assign(
      new DbError('PGRST202', `Could not find the function public.${name}(${keys.sort().join(', ')}) in the schema cache`),
      { hint },
    )
  }
  // The signed-out role can execute nothing.
  if (ctx.uid === null) throw new DbError('42501', `permission denied for function ${name}`)
  return rpc.run(ctx, args)
}
