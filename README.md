# Kid Quest

Elementary students earn screen time by finishing short learning quests. Videos and games unlock only with earned time. Parents and teachers control everything from a separate app.

| App | URL (dev) | For |
|---|---|---|
| Landing | `http://localhost:5179/` | Picks an app |
| **Student app** | `http://localhost:5179/kid/` | The student's tablet/phone: daily practice (Math, Vocabulary, Reading, Logic), assigned lessons, Play tab (videos + games) |
| **Grown-ups app** | `http://localhost:5179/parent/` | Parents & teachers: students, devices, rules, videos, bonus time, pause play, classes, teaching materials, lesson builder |

How it fits together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it locally

Needs Node 20+ and Docker Desktop (for the local Supabase backend).

```powershell
npm install
npm run db:start          # starts local Supabase in Docker (first run downloads images)
npx supabase functions serve   # in a second terminal: edge functions (RAG + lesson writer)
npm run dev               # http://localhost:5179
```

Create `.env.local` (git-ignored) with the values from `npx supabase status`:

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<anon key>
```

Without `.env.local` the student app still works on its own ("Use on this device only") with a local parent PIN.

## Using it

1. Open the **Grown-ups app**, sign up, **Add student** (first name or nickname only).
2. On the student page tap **Link a student device** → an 8-character code.
3. On the student's device open the **Student app** and type the code. Set a device PIN.
4. Finish a practice set on the student device → time shows up live on the parent's dashboard. Pause play time or add bonus time from the parent app.
5. Teachers: **Classes → New class** (share the join code), **Lessons → Materials** (paste or upload notes; they're chunked and embedded for search), **New lesson** → pick materials → *Write lesson* → edit questions → **Publish** → **Assign** to a class or student.

## Make it a real lock

A web app can't stop someone from pressing Home. Use the phone's built-in lock:

- **iPhone/iPad:** add the Student app to the Home Screen, then Settings → Accessibility → **Guided Access**; triple-click the side button inside the app to start.
- **Android:** Settings → Security → **App pinning**; pin the Student app from Recent apps.

## AI lesson writing (off by default)

Lesson text and questions are made by a free built-in question maker. Optionally, Claude can write lessons grounded in your uploaded materials (RAG). It costs about **$0.05–0.08 per lesson** and stays off until enabled:

```powershell
npx supabase secrets set AI_ENABLED=true ANTHROPIC_API_KEY=<your key> AI_DAILY_LIMIT=20
```

(For local dev, put those in `supabase/functions/.env` instead.) Every AI-written lesson is a draft a grown-up reviews before students see it.

## Tests

```powershell
npm test                 # unit tests (logic, sync, parent view-models)
npm run test:functions   # edge-function helpers
npm run db:test          # pgTAP: RLS + RPC security tests (needs db:start)
npm run build            # type-check + production build
```

## Deploying

Create a Supabase project, `npx supabase link`, `npx supabase db push`, `npx supabase functions deploy`, then host `dist/` (after `npm run build`) on any static host with HTTPS (needed for "Add to Home Screen") and set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` to the project's values at build time.
