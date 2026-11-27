-- EXELYN AI initial Supabase/Postgres schema
-- Multi-tenant BYOK model. user_id references auth.users(id).

create extension if not exists pgcrypto;

-- ── User profiles (supplements Supabase Auth) ───────────────────────────
create table if not exists exelyn.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── User settings (per-user key/value) ──────────────────────────────────
create table if not exists exelyn.user_settings (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- ── Global settings (admin/system) ──────────────────────────────────────
create table if not exists exelyn.settings (
  key text primary key,
  value text not null
);

-- ── Unified API keys (per-user exelyn-... bearer tokens) ────────────────
create table if not exists exelyn.unified_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Default',
  key_hash text not null unique,
  key_prefix text not null,
  encrypted_key text,
  iv text,
  auth_tag text,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists idx_unified_api_keys_user on exelyn.unified_api_keys(user_id);
create index if not exists idx_unified_api_keys_hash on exelyn.unified_api_keys(key_hash);

-- ── Provider keys (BYOK, per-user) ──────────────────────────────────────
create table if not exists exelyn.api_keys (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  label text not null default '',
  encrypted_key text not null,
  iv text not null,
  auth_tag text not null,
  status text not null default 'unknown',
  enabled integer not null default 1,
  created_at timestamptz not null default now(),
  last_checked_at timestamptz,
  base_url text,
  last_health_error text,
  model_scope_json text,
  proxy_url text,
  proxy_username text,
  proxy_password_enc text,
  proxy_password_iv text,
  proxy_password_tag text,
  monthly_request_cap integer not null default 0,
  monthly_token_cap bigint not null default 0,
  group_label text,
  last_healthy_at timestamptz,
  verification_basis text
);
create index if not exists idx_api_keys_user_platform on exelyn.api_keys(user_id, platform);

-- ── Models catalog ──────────────────────────────────────────────────────
-- Global built-in models have user_id NULL. User custom models have user_id set.
create table if not exists exelyn.models (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  platform text not null,
  model_id text not null,
  display_name text not null,
  intelligence_rank integer not null default 0,
  speed_rank integer not null default 0,
  size_label text not null default '',
  rpm_limit integer,
  rpd_limit integer,
  tpm_limit integer,
  tpd_limit bigint,
  monthly_token_budget text not null default '',
  context_window integer,
  enabled integer not null default 1,
  supports_vision integer not null default 0,
  supports_tools integer not null default 0,
  key_id bigint references exelyn.api_keys(id) on delete set null,
  source text not null default 'catalog',
  supports_reasoning integer not null default 0,
  supports_json integer not null default 0,
  supports_streaming integer not null default 1,
  input_modalities_json text,
  output_modalities_json text,
  meta_json text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists idx_models_global_unique on exelyn.models(platform, model_id) where user_id is null;
create unique index if not exists idx_models_user_unique on exelyn.models(user_id, platform, model_id) where user_id is not null;
create index if not exists idx_models_user on exelyn.models(user_id);

-- ── Fallback / routing ──────────────────────────────────────────────────
create table if not exists exelyn.fallback_config (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  model_db_id bigint not null references exelyn.models(id) on delete cascade,
  priority integer not null,
  enabled integer not null default 1,
  unique(user_id, model_db_id)
);

create table if not exists exelyn.profiles (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  emoji text not null default '',
  color text not null default '#6366f1',
  type text not null default 'custom',
  is_favorite integer not null default 0,
  sort_order integer not null default 0,
  auto_sort text,
  layout_config text,
  auto_include_new_models integer not null default 1,
  routing_strategy text,
  created_at timestamptz not null default now()
);
create index if not exists idx_profiles_user on exelyn.profiles(user_id);

create table if not exists exelyn.profile_models (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id bigint not null references exelyn.profiles(id) on delete cascade,
  model_db_id bigint not null references exelyn.models(id) on delete cascade,
  priority integer not null,
  enabled integer not null default 1,
  unique(profile_id, model_db_id)
);
create index if not exists idx_profile_models_user on exelyn.profile_models(user_id);

-- ── Requests / analytics ────────────────────────────────────────────────
create table if not exists exelyn.requests (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  model_id text not null,
  key_id bigint,
  status text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  latency_ms integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  requested_model text,
  ttfb_ms integer,
  request_type text not null default 'chat',
  client_ip text,
  client_user_agent text,
  served_model text,
  client_agent text,
  caller text,
  model_db_id bigint,
  failure_attribution text,
  media_model_db_id bigint
);
create index if not exists idx_requests_user_created on exelyn.requests(user_id, created_at desc);
create index if not exists idx_requests_user_platform on exelyn.requests(user_id, platform);
create index if not exists idx_requests_user_key on exelyn.requests(user_id, key_id);

create table if not exists exelyn.request_attempts (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id bigint references exelyn.requests(id) on delete cascade,
  attempt integer not null default 1,
  platform text,
  model_id text,
  key_id bigint,
  status text,
  error text,
  latency_ms integer,
  created_at timestamptz not null default now(),
  error_summary text,
  key_label text
);
create index if not exists idx_request_attempts_user_req on exelyn.request_attempts(user_id, request_id);

-- ── Rate limits / quotas ────────────────────────────────────────────────
create table if not exists exelyn.rate_limit_usage (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  model_id text not null,
  key_id bigint not null,
  kind text not null check (kind in ('request', 'tokens')),
  tokens integer not null default 0,
  created_at_ms bigint not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_rate_limit_usage_lookup on exelyn.rate_limit_usage(user_id, platform, model_id, key_id, kind, created_at_ms);

create table if not exists exelyn.rate_limit_cooldowns (
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  model_id text not null,
  key_id bigint not null,
  expires_at_ms bigint not null,
  created_at timestamptz not null default now(),
  source text not null default 'heuristic',
  set_at_ms bigint,
  primary key (user_id, platform, model_id, key_id)
);
create index if not exists idx_rate_limit_cooldowns_expires on exelyn.rate_limit_cooldowns(expires_at_ms);

create table if not exists exelyn.provider_quota_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  key_id bigint not null,
  quota_pool_key text not null,
  metric text not null,
  limit_value bigint,
  remaining_value bigint,
  reset_at timestamptz,
  reset_strategy text not null default 'unknown',
  source text not null default 'probe',
  confidence real not null default 0,
  notes text,
  observed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, platform, key_id, quota_pool_key, metric)
);

create table if not exists exelyn.provider_quota_observations (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  key_id bigint not null,
  provider_account_id text,
  model_id text,
  quota_pool_key text not null,
  metric text not null,
  status_code integer,
  limit_value bigint,
  remaining_value bigint,
  reset_at timestamptz,
  retry_after_ms bigint,
  reset_strategy text not null default 'unknown',
  source text not null default 'probe',
  confidence real not null default 0,
  notes text,
  raw_json text,
  endpoint text,
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists idx_provider_quota_obs_user on exelyn.provider_quota_observations(user_id, platform, key_id, observed_at desc);

-- ── Cache / idempotency ─────────────────────────────────────────────────
create table if not exists exelyn.response_cache (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  cache_key text not null,
  model_id text,
  request_hash text,
  response_json text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  hit_count integer not null default 0,
  unique(user_id, cache_key)
);
create index if not exists idx_response_cache_user_expires on exelyn.response_cache(user_id, expires_at);

create table if not exists exelyn.idempotency_claims (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  idem_key text not null,
  request_hash text,
  status text not null default 'pending',
  response_json text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, idem_key)
);

-- ── Usage counters ──────────────────────────────────────────────────────
create table if not exists exelyn.key_monthly_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  key_id bigint not null,
  month text not null,
  request_count bigint not null default 0,
  token_count bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, key_id, month)
);

create table if not exists exelyn.model_monthly_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  model_db_id bigint not null,
  month text not null,
  request_count bigint not null default 0,
  token_count bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, model_db_id, month)
);

-- ── Client profiles / conversations / misc per-user ────────────────────
create table if not exists exelyn.client_profiles (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  api_key_hash text,
  encrypted_api_key text,
  iv text,
  auth_tag text,
  system_prompt text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_client_profiles_user on exelyn.client_profiles(user_id);

create table if not exists exelyn.playground_conversations (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation',
  model text,
  messages_json text not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_playground_conversations_user on exelyn.playground_conversations(user_id, updated_at desc);

create table if not exists exelyn.search_requests (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  query text,
  provider text,
  status text,
  latency_ms integer,
  created_at timestamptz not null default now()
);

create table if not exists exelyn.decision_requests (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  model_id text,
  status text,
  latency_ms integer,
  created_at timestamptz not null default now()
);

-- ── Catalog/global tables (shared) ──────────────────────────────────────
create table if not exists exelyn.catalog_model_tombstones (
  platform text not null,
  model_id text not null,
  source text not null default 'user',
  reason text,
  created_at timestamptz not null default now(),
  primary key (platform, model_id)
);

create table if not exists exelyn.model_overrides (
  platform text not null,
  model_id text not null,
  override_json text not null,
  updated_at timestamptz not null default now(),
  primary key (platform, model_id)
);

create table if not exists exelyn.model_probe_status (
  model_db_id bigint primary key,
  status text,
  checked_at timestamptz,
  latency_ms integer,
  error text
);

create table if not exists exelyn.embedding_models (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  platform text not null,
  model_id text not null,
  display_name text not null,
  enabled integer not null default 1,
  dimensions integer,
  context_window integer,
  created_at timestamptz not null default now()
);

create table if not exists exelyn.media_models (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  platform text not null,
  model_id text not null,
  display_name text not null,
  modality text not null default 'image',
  enabled integer not null default 1,
  meta_json text,
  created_at timestamptz not null default now()
);

-- ── RLS (server uses service role; policies protect direct client access) ─
alter table exelyn.user_profiles enable row level security;
alter table exelyn.user_settings enable row level security;
alter table exelyn.unified_api_keys enable row level security;
alter table exelyn.api_keys enable row level security;
alter table exelyn.models enable row level security;
alter table exelyn.fallback_config enable row level security;
alter table exelyn.profiles enable row level security;
alter table exelyn.profile_models enable row level security;
alter table exelyn.requests enable row level security;
alter table exelyn.request_attempts enable row level security;
alter table exelyn.rate_limit_usage enable row level security;
alter table exelyn.rate_limit_cooldowns enable row level security;
alter table exelyn.provider_quota_state enable row level security;
alter table exelyn.provider_quota_observations enable row level security;
alter table exelyn.response_cache enable row level security;
alter table exelyn.idempotency_claims enable row level security;
alter table exelyn.key_monthly_usage enable row level security;
alter table exelyn.model_monthly_usage enable row level security;
alter table exelyn.client_profiles enable row level security;
alter table exelyn.playground_conversations enable row level security;
alter table exelyn.search_requests enable row level security;
alter table exelyn.decision_requests enable row level security;

-- Basic owner policies
do $$ begin
  -- user_profiles
  if not exists (select 1 from pg_policies where tablename='user_profiles' and policyname='user_profiles_owner') then
    create policy user_profiles_owner on exelyn.user_profiles for all using (auth.uid() = id) with check (auth.uid() = id);
  end if;
end $$;

-- Generic owner policies for tables with user_id
do $$
declare t text;
begin
  foreach t in array array[
    'user_settings','unified_api_keys','api_keys','fallback_config','profiles','profile_models',
    'requests','request_attempts','rate_limit_usage','rate_limit_cooldowns','provider_quota_state',
    'provider_quota_observations','response_cache','idempotency_claims','key_monthly_usage','model_monthly_usage',
    'client_profiles','playground_conversations','search_requests','decision_requests'
  ] loop
    execute format('drop policy if exists %I_owner on exelyn.%I', t, t);
    execute format('create policy %I_owner on exelyn.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t, t);
  end loop;
end $$;

-- models: readable global, writable own
drop policy if exists models_select on exelyn.models;
create policy models_select on exelyn.models for select using (user_id is null or auth.uid() = user_id);
drop policy if exists models_write on exelyn.models;
create policy models_write on exelyn.models for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Global tables readable by authenticated users
alter table exelyn.catalog_model_tombstones enable row level security;
alter table exelyn.model_overrides enable row level security;
alter table exelyn.model_probe_status enable row level security;
drop policy if exists catalog_model_tombstones_read on exelyn.catalog_model_tombstones;
create policy catalog_model_tombstones_read on exelyn.catalog_model_tombstones for select to authenticated using (true);
drop policy if exists model_overrides_read on exelyn.model_overrides;
create policy model_overrides_read on exelyn.model_overrides for select to authenticated using (true);
drop policy if exists model_probe_status_read on exelyn.model_probe_status;
create policy model_probe_status_read on exelyn.model_probe_status for select to authenticated using (true);
