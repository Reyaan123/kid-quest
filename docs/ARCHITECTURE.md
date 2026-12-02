# Kid Quest architecture (contract)

Two apps, one Supabase backend, one shared logic layer.

| Piece | Path | Who uses it |
|---|---|---|
| **Kid app** | `kid/index.html` → `src/kid/**` | The child's tablet/phone. Locked-down launcher: quests, lessons, videos, games. |
| **Grown-ups app** | `parent/index.html` → `src/parent/**` | Parents and teachers on their own phone/computer. Sign in by email. |
| Landing page | `index.html` → `src/landing.ts` | Chooses Kid app or Grown-ups app. |
| Shared pure logic | `src/logic/**` | Both apps + unit tests. No DOM. |
| Shared UI kit | `src/shared/**` (`theme.css`, `art.ts`, `dom.ts`, `backend.ts`) | Both apps. |
| Backend | `supabase/**` (migrations, edge functions, SQL tests) | Supabase project (local via Docker for dev). |

## Principles

1. **Offline first.** The kid app always renders from its localStorage cache; the backend syncs it. With no Supabase configured (`VITE_SUPABASE_URL` unset) the kid app runs in **standalone mode** exactly like v1 (local PIN, local settings).
2. **Server is the authority for earned time.** Quest rewards are computed in SQL (`award_quest`) using the child's settings; the device can only *spend* time.
3. **Kids have no accounts and no PII.** A kid device signs in with Supabase **anonymous auth** and is paired to a child profile by the parent. Child rows hold a nickname + avatar only.
4. **Free by default.** Embeddings use Supabase's built-in `gte-small` (384 dims, free). Question writing uses the free offline generator (`src/logic/lessons.ts`) unless the owner turns on Claude (`AI_ENABLED=true` + `ANTHROPIC_API_KEY` secret). AI output is always a *draft* a grown-up reviews.
5. **RLS on every table.** No `security definer` function may skip an ownership check. Vector search runs as **security invoker** so RLS applies.

## Data model (`supabase/migrations/*_init.sql`)

```
profiles(id uuid pk → auth.users, display_name text, created_at)
children(id uuid pk, owner_id uuid → profiles, nickname text(≤20), avatar text  -- critter name
         settings jsonb  -- Settings shape from src/logic/types.ts
         videos jsonb    -- Video[]
         balance_seconds int ≥0, earned_date date, earned_seconds int ≥0,
         stars int, quests_done int, locked boolean default false, updated_at)
devices(user_id uuid pk → auth.users (anonymous), child_id uuid → children on delete cascade,
        label text, paired_at, last_seen)
pairing_codes(code text pk  -- 8 chars, alphabet ABCDEFGHJKLMNPQRSTUVWXYZ23456789
              child_id, created_by, expires_at  -- now()+15 min, single use)
pair_attempts(user_id, at)  -- rate limit: max 10 failures / hour / user
classes(id uuid pk, teacher_id → profiles, name text(≤60), join_code text unique (8 chars), created_at)
class_members(class_id, child_id, added_by, pk(class_id, child_id))
materials(id uuid pk, author_id → profiles, title text(≤120), content text(≤50k), created_at)
material_chunks(id bigserial, material_id → materials cascade, author_id, chunk_index int,
                content text, embedding vector(384))  -- hnsw index, cosine
lessons(id uuid pk, author_id → profiles, title text(≤60), text text(≤5000),
        questions jsonb  -- Question[] {prompt, choices[2..4], answer}
        status text check in ('draft','published'), created_at, updated_at)
assignments(id uuid pk, lesson_id → lessons cascade, class_id → classes null, child_id → children null,
            assigned_by, created_at, check exactly one of class_id/child_id)
quest_log(id bigserial, child_id, lesson_id null, subject text, correct int, total int,
          seconds_awarded int, created_at)
ai_usage(author_id, day date, calls int, pk(author_id, day))
```

### RLS summary

| Table | Grown-up (owner/author/teacher) | Kid device (anonymous) |
|---|---|---|
| profiles | read/update own row | — |
| children | full CRUD where `owner_id = auth.uid()` | **select** own child (via `devices`) |
| devices | select/delete for own children | select own row |
| classes | teacher CRUD own; parents read classes their children are in | — |
| class_members | teacher of class select/delete; child owner select/delete | — |
| materials, material_chunks | author only | — |
| lessons | author CRUD; child owner may **select** lessons assigned to their child or child's classes | via `kid_state()` only |
| assignments | assigned_by CRUD; teacher of class; child owner select | via `kid_state()` only |
| quest_log | child owner select | via `award_quest()` only |
| pairing_codes, pair_attempts, ai_usage | none (RPC only) | none |

Anonymous users (`auth.jwt()->>'is_anonymous' = 'true'`) must never be able to create children, classes, materials or lessons.

## RPCs (all `security definer set search_path = public`, check `auth.uid()`)

| RPC | Caller | Does |
|---|---|---|
| `create_pairing_code(p_child uuid) → text` | child owner | new 8-char code, 15 min |
| `pair_device(p_code text, p_label text) → uuid` | any signed-in (anonymous) user | consumes code, upserts `devices`, returns child_id. Rate limited. Errors: `invalid_code`, `rate_limited` |
| `join_class(p_code text, p_child uuid) → json {class_id, name}` | child owner | adds child to class |
| `kid_state() → json` | kid device | `{child:{id,nickname,avatar,settings,videos,balance_seconds,earned_date,earned_seconds,stars,quests_done,locked}, lessons:[{id,title,text,questions,teacher}]}` — published lessons assigned to the child or its classes, newest first, max 30 |
| `award_quest(p_subject text, p_correct int, p_total int, p_lesson uuid default null) → json {passed, stars, seconds_awarded, capped, balance_seconds}` | kid device | same rules as `src/logic/rewards.ts awardQuest`; day = `(now() at time zone 'utc')::date`; logs `quest_log`. Rejects `p_total` outside 1..20, `p_correct` outside 0..p_total, and more than 30 quests/hour |
| `spend_time(p_seconds int) → int` | kid device | subtract `least(p_seconds, 120)`, floor 0, returns new balance; touches `devices.last_seen` |
| `add_bonus(p_child uuid, p_minutes int) → int` | child owner | +minutes (1..120), returns balance |
| `match_material_chunks(p_query vector(384), p_count int default 6) → setof (material_id, title, content, similarity)` | author | **security invoker**; author's own chunks only |

Realtime: `children` is in the `supabase_realtime` publication. The kid app subscribes to its child row and re-pulls `kid_state()` on change, on focus and every 60 s.

## Edge functions (`supabase/functions/*`, Deno)

* `ingest-material` — `POST {material_id}` with the author's JWT. Chunks `content` (~800 chars, 150 overlap, sentence-aware), embeds each chunk with `new Supabase.ai.Session('gte-small')` (`mean_pool: true, normalize: true`), replaces that material's chunks. Returns `{chunks}`.
* `search-materials` — `POST {query, count}` → embeds query, calls `match_material_chunks` with the caller's JWT. Free. Used by the "Find in my materials" panel.
* `generate-lesson` — `POST {topic, count, material_ids?}`. Retrieves top chunks (RAG), then:
  * if `AI_ENABLED !== 'true'` or no `ANTHROPIC_API_KEY` → `503 {error:'ai_not_configured', context:[...chunks]}` (the client then builds the lesson text from the retrieved chunks and uses the offline generator);
  * else checks `ai_usage` (≤ `AI_DAILY_LIMIT`, default 20/day/author), calls Claude (`npm:@anthropic-ai/sdk`, model `claude-opus-5-5`, `output_config: {effort: 'low', format: json_schema}`, server-side fallbacks `fallbacks: "default"` with beta `server-side-fallback-2026-07-01`) with the chunks as grounded context, validates every question (answer ∈ choices, 2–4 unique choices, lengths), returns `{title, text, questions, sources}` as a **draft**. Estimated cost ≈ $0.05–0.08 per call.

## Client backend module (`src/shared/backend.ts`)

One small typed wrapper around `@supabase/supabase-js` used by both apps. `isConfigured()` is false when env vars are missing. Errors are returned as `{ ok: false, error: string }` with friendly text; never thrown into UI code.

## Env

`.env.local` (not committed): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Edge function secrets: `AI_ENABLED`, `ANTHROPIC_API_KEY`, `AI_DAILY_LIMIT`.
