/** Web Push subscriptions (15.8): the demo accepts the calls from grown-ups and stores nothing (`push` is not a demo feature). */
import { requireGrownup, type Ctx } from './access'
import type { Args } from './args'
import type { Json } from './types'

export function savePushSubscription(ctx: Ctx, _args: Args): Json {
  requireGrownup(ctx)
  return null
}

export function deletePushSubscription(ctx: Ctx, _args: Args): Json {
  requireGrownup(ctx)
  return null
}
