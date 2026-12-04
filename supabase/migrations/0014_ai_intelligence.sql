-- Phase 16: BRANDORA AI Intelligence System
-- Adds AI feature controls, prompt management, privacy-safe usage/cost telemetry,
-- human-reviewed generated drafts, and pgvector product similarity storage.

create extension if not exists vector;

-- 1. Admin AI Feature Flags, Cost Limits & Prompt Management
create table if not exists public.ai_feature_configs (
  feature_key text primary key check (
    feature_key in (
      'shopping_assistant',
      'nl_search',
      'recommendations',
      'brand_writer',
      'product_categorizer',
      'similarity_search',
      'trend_analytics'
    )
  ),
  display_name text not null,
  is_enabled boolean not null default true,
  daily_request_limit integer not null default 2000 check (daily_request_limit >= 0),
  daily_cost_limit_cents integer not null default 500 check (daily_cost_limit_cents >= 0),
  cache_ttl_seconds integer not null default 60 check (cache_ttl_seconds >= 0),
  system_prompt text not null default '',
  model_name text not null default 'deterministic+optional-llm',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_ai_feature_configs_updated_at on public.ai_feature_configs;
create trigger trg_ai_feature_configs_updated_at
  before update on public.ai_feature_configs
  for each row execute function public.set_updated_at();

alter table public.ai_feature_configs enable row level security;

drop policy if exists "ai_feature_configs_public_read" on public.ai_feature_configs;
create policy "ai_feature_configs_public_read"
  on public.ai_feature_configs for select
  using (true);

drop policy if exists "ai_feature_configs_admin_manage" on public.ai_feature_configs;
create policy "ai_feature_configs_admin_manage"
  on public.ai_feature_configs for all
  using (public.has_admin_tier(array['super_admin', 'admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin']));

insert into public.ai_feature_configs (feature_key, display_name, is_enabled, daily_request_limit, daily_cost_limit_cents, cache_ttl_seconds, system_prompt)
values
  ('shopping_assistant', 'AI Shopping Assistant', true, 5000, 1000, 30, 'Only recommend grounded verified BRANDORA database items. Never fabricate prices, stock, or links.'),
  ('nl_search', 'Natural Language Search', true, 8000, 800, 30, 'Extract structured category, country, budget, currency, and product attribute filters strictly from query intent.'),
  ('recommendations', 'Personalized & Alternative Recommendations', true, 10000, 500, 60, 'Rank grounded brands and products using category, attributes, availability, and user consent settings.'),
  ('brand_writer', 'AI Brand Writing Assistant', true, 500, 1000, 0, 'Draft brand story, SEO titles, meta descriptions, and social copy requiring human review before publication.'),
  ('product_categorizer', 'AI Product Categorization', true, 1000, 500, 0, 'Classify submitted products into valid BRANDORA categories, tags, and search keywords for human approval.'),
  ('similarity_search', 'Similar Product Discovery', true, 8000, 400, 120, 'Compare category, attributes, style, material, and price proximity without unverified authenticity claims.'),
  ('trend_analytics', 'Internal Platform Trend Analytics', true, 2000, 200, 120, 'Summarize internal BRANDORA search and view telemetry explicitly distinct from external market research.')
on conflict (feature_key) do nothing;

-- 2. Privacy-Conscious AI Usage, Token Cost & Error Telemetry
create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  feature_key text not null references public.ai_feature_configs(feature_key) on delete cascade,
  actor_role text not null default 'anonymous',
  provider text not null default 'brandora_nlu',
  model text not null default 'deterministic-v1',
  prompt_tokens integer not null default 0 check (prompt_tokens >= 0),
  completion_tokens integer not null default 0 check (completion_tokens >= 0),
  estimated_cost_micros integer not null default 0 check (estimated_cost_micros >= 0),
  latency_ms integer not null default 0 check (latency_ms >= 0),
  cached boolean not null default false,
  status text not null default 'success' check (status in ('success', 'blocked_safety', 'rate_limited', 'disabled', 'error')),
  error_code text,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_usage_created on public.ai_usage_logs(created_at desc);
create index if not exists idx_ai_usage_feature_day on public.ai_usage_logs(feature_key, created_at desc);

alter table public.ai_usage_logs enable row level security;

drop policy if exists "ai_usage_logs_admin_only" on public.ai_usage_logs;
create policy "ai_usage_logs_admin_only"
  on public.ai_usage_logs for select
  using (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']));

-- 3. Human-Reviewed AI Drafts (Brand Copy & Product Categorization)
create table if not exists public.ai_generated_drafts (
  id uuid primary key default gen_random_uuid(),
  draft_type text not null check (draft_type in ('brand_writing', 'product_categorization')),
  entity_type text not null check (entity_type in ('brand', 'product')),
  entity_id uuid,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  input_summary jsonb not null default '{}'::jsonb,
  generated_payload jsonb not null default '{}'::jsonb,
  review_status text not null default 'pending_review' check (review_status in ('pending_review', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_drafts_owner on public.ai_generated_drafts(owner_id, review_status);

drop trigger if exists trg_ai_generated_drafts_updated_at on public.ai_generated_drafts;
create trigger trg_ai_generated_drafts_updated_at
  before update on public.ai_generated_drafts
  for each row execute function public.set_updated_at();

alter table public.ai_generated_drafts enable row level security;

drop policy if exists "ai_drafts_owner_or_admin" on public.ai_generated_drafts;
create policy "ai_drafts_owner_or_admin"
  on public.ai_generated_drafts for all
  using (auth.uid() = owner_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (auth.uid() = owner_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

-- 4. Product Embeddings for Vector Similarity Discovery
create table if not exists public.product_embeddings (
  product_id uuid primary key references public.products(id) on delete cascade,
  embedding vector(1536),
  attribute_tokens text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.product_embeddings enable row level security;

drop policy if exists "product_embeddings_public_read" on public.product_embeddings;
create policy "product_embeddings_public_read"
  on public.product_embeddings for select
  using (true);
