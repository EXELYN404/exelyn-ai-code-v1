# EXELYN AI

Agent canvas for a coding agent you can watch: execution traces, a live preview
of the HTML it generates, and GitHub commits you approve. Built on the
OpenHands Agent Canvas frontend (React Router 8 + Vite + Tailwind 4 + HeroUI),
rebranded for EXELYN AI, with Supabase auth and a Vercel-ready static build.

```
src/
  routes/landing.tsx        marketing page at /
  routes/{login,register,forgot-password,reset-password}.tsx
  components/auth/          Supabase auth form + route guard
  components/brand/         EXELYN mark / wordmark / lockup
  root.tsx                  public routes bypass the agent bootstrap
  routes.ts                 public surface + app shell (guarded by session)
supabase/schema.sql         profiles + workspaces, RLS on
```

## Local development

```bash
cp .env.example .env      # optional: fill Supabase keys
npm install
npm run dev:mock          # full UI on MSW fixtures, no backend needed
npm run dev               # starts a local agent-server too (needs Node 24)
```

`npm run dev:mock` is the fastest way to see the product: the landing page, the
auth screens (demo mode when Supabase keys are absent) and the workspace.

## Supabase

1. Create/choose a project at https://supabase.com/dashboard.
2. SQL editor → run `supabase/schema.sql`.
3. Authentication → Providers → enable Email, GitHub and/or Google as needed.
4. Authentication → URL Configuration → add your Vercel domain to *Site URL*
   and *Redirect URLs* (`https://<your-domain>/reset-password`,
   `https://<your-domain>/conversations`).
5. Project Settings → API → copy the URL and the anon key into
   `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.

Without those env vars the app runs in demo mode: the guard opens and the auth
pages offer a "Continue to demo" button.

## Deploy to Vercel

The repo already ships `vercel.json` (custom install script) and the React
Router Vercel preset, so no `rewrites` are needed.

```bash
vercel                      # preview
vercel --prod               # production
```

Environment variables to set in Vercel → Settings → Environment Variables:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://<project>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | anon/public key |
| `VITE_BACKEND_BASE_URL` | URL of your agent-server (optional) |
| `VITE_SESSION_API_KEY` | agent-server session key (optional) |

### What runs where

| Piece | Host | Notes |
| --- | --- | --- |
| Landing, auth, workspace UI | Vercel (static SPA) | this repo |
| Auth + user data | Supabase | `supabase/schema.sql` |
| Coding agent runtime | any container host | needs Docker; Vercel cannot run it |

The agent runtime is the one piece that cannot live on Vercel. Until it is
deployed, use `VITE_MOCK_API=true` in the Vercel project to serve the workspace
from fixtures, or point `VITE_BACKEND_BASE_URL` at a hosted agent-server.

## Publish to GitHub

```bash
git remote add origin https://github.com/<owner>/<repo>.git
git push -u origin main
```

The history in this checkout comes from the OpenHands repository (MIT). If you
want a clean history for the new project, start a fresh repository:

```bash
rm -rf .git && git init && git add -A && git commit -m "feat: EXELYN AI agent canvas"
```

## License

MIT. See `LICENSE`.
