# Supabase project: `exelyn-ai`

The deployed project (`othdlcnvnkdeunnivlrr`, ap-southeast-1) already carries the
EXELYN schema. Nothing in this repo creates tables — the frontend only uses
Supabase for **auth** today, so the migration history lives with the project, not
here.

Tables the UI is expected to grow into (already present):

| Table | Used for |
| --- | --- |
| `profiles` | one row per user (`username`, `display_name`, `avatar_url`, `locale`, `theme`) |
| `user_settings` | per-user workspace defaults (`default_model`, `settings` jsonb) |
| `projects` | project + repo binding (`repository_url`, `repository_branch`, `vercel_url`) |
| `conversations`, `messages` | chat history |
| `github_installations`, `github_repositories` | GitHub App installs and repo mirrors |
| `ai_providers`, `ai_provider_keys`, `ai_models`, `ai_logical_models*` | model catalog and routing |
| `usage_logs`, `ai_usage_logs`, `ai_usage_daily`, `user_quotas` | metering |

Auth configuration that the app relies on:

1. Providers → Email (password), GitHub, Google.
2. URL Configuration → Site URL = your Vercel domain; Redirect URLs must include
   `https://<domain>/reset-password` and `https://<domain>/conversations`.
3. Project Settings → API → `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
