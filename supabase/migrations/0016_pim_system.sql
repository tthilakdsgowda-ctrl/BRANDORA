-- Phase 18: BRANDORA Product Information Management (PIM) System
-- Integrates cleanly with existing public.products, public.brands, public.categories, and public.ai_generated_drafts.

-- 1. Extend public.products with PIM identification, quality score, and sync columns
alter table public.products
  add column if not exists sku text,
  add column if not exists model_number text,
  add column if not exists subcategory text not null default '',
  add column if not exists country_code text,
  add column if not exists image_url text,
  add column if not exists image_hash text,
  add column if not exists quality_score integer not null default 0 check (quality_score between 0 and 100),
  add column if not exists last_synced_at timestamptz,
  add column if not exists has_broken_url boolean not null default false;

create index if not exists idx_products_brand_sku on public.products(brand_id, sku) where sku is not null;
create index if not exists idx_products_brand_model on public.products(brand_id, model_number) where model_number is not null;
create index if not exists idx_products_quality on public.products(brand_id, quality_score);

-- 2. Configurable Product Quality Score Rules
create table if not exists public.pim_quality_configs (
  id uuid primary key default gen_random_uuid(),
  weights jsonb not null default '{"title":10,"sku":10,"modelNumber":10,"description":15,"category":10,"image":15,"priceCurrency":10,"officialUrl":10,"country":5,"variations":5}'::jsonb,
  completeness_disclaimer text not null default 'Product quality score measures catalog data completeness only and does not represent product authenticity verification.',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.pim_quality_configs enable row level security;

drop policy if exists "pim_quality_configs_public_read" on public.pim_quality_configs;
create policy "pim_quality_configs_public_read"
  on public.pim_quality_configs for select
  using (true);

drop policy if exists "pim_quality_configs_admin_manage" on public.pim_quality_configs;
create policy "pim_quality_configs_admin_manage"
  on public.pim_quality_configs for all
  using (public.has_admin_tier(array['super_admin', 'admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin']));

insert into public.pim_quality_configs (completeness_disclaimer)
select 'Product quality score measures catalog data completeness only and does not represent product authenticity verification.'
where not exists (select 1 from public.pim_quality_configs);

-- 3. Product Variations (Sizes, Colors, Models)
create table if not exists public.product_variations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text not null check (char_length(trim(sku)) >= 1),
  size text not null default '',
  color text not null default '',
  model_variant text not null default '',
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  availability text not null default 'in_stock' check (availability in ('in_stock', 'out_of_stock', 'limited_edition', 'pre_order')),
  stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_product_variations_product on public.product_variations(product_id);
create index if not exists idx_product_variations_sku on public.product_variations(sku);

drop trigger if exists trg_product_variations_updated_at on public.product_variations;
create trigger trg_product_variations_updated_at
  before update on public.product_variations
  for each row execute function public.set_updated_at();

alter table public.product_variations enable row level security;

drop policy if exists "product_variations_public_or_owner" on public.product_variations;
create policy "product_variations_public_or_owner"
  on public.product_variations for select
  using (
    is_active = true
    or exists (
      select 1 from public.products p
      join public.brands b on b.id = p.brand_id
      where p.id = product_variations.product_id and (b.owner_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "product_variations_owner_manage" on public.product_variations;
create policy "product_variations_owner_manage"
  on public.product_variations for all
  using (
    exists (
      select 1 from public.products p
      join public.brands b on b.id = p.brand_id
      where p.id = product_variations.product_id and (b.owner_id = auth.uid() or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.products p
      join public.brands b on b.id = p.brand_id
      where p.id = product_variations.product_id and (b.owner_id = auth.uid() or public.is_admin())
    )
  );

-- 4. Bulk Import Jobs & Queue
create table if not exists public.pim_import_jobs (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  submitted_by uuid not null references public.profiles(id) on delete cascade,
  source_type text not null check (source_type in ('csv', 'excel', 'manual', 'feed', 'merchant_api')),
  file_name text not null default '',
  column_mapping jsonb not null default '{}'::jsonb,
  total_rows integer not null default 0 check (total_rows >= 0),
  processed_rows integer not null default 0 check (processed_rows >= 0),
  created_count integer not null default 0 check (created_count >= 0),
  updated_count integer not null default 0 check (updated_count >= 0),
  duplicate_flagged_count integer not null default 0 check (duplicate_flagged_count >= 0),
  error_count integer not null default 0 check (error_count >= 0),
  errors jsonb not null default '[]'::jsonb,
  last_checkpoint_row integer not null default 0,
  status text not null default 'queued' check (
    status in ('queued', 'preview', 'processing', 'completed', 'completed_with_errors', 'failed', 'rolled_back')
  ),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_pim_import_jobs_brand on public.pim_import_jobs(brand_id, created_at desc);
create index if not exists idx_pim_import_jobs_status on public.pim_import_jobs(status);

alter table public.pim_import_jobs enable row level security;

drop policy if exists "pim_import_jobs_owner_or_admin" on public.pim_import_jobs;
create policy "pim_import_jobs_owner_or_admin"
  on public.pim_import_jobs for all
  using (
    exists (select 1 from public.brands b where b.id = pim_import_jobs.brand_id and (b.owner_id = auth.uid() or public.is_admin()))
  )
  with check (
    exists (select 1 from public.brands b where b.id = pim_import_jobs.brand_id and (b.owner_id = auth.uid() or public.is_admin()))
  );

-- 5. Duplicate Detection Candidates (Never auto-merges uncertain records)
create table if not exists public.pim_duplicate_candidates (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  product_a_id uuid references public.products(id) on delete cascade,
  product_b_id uuid references public.products(id) on delete cascade,
  candidate_title text not null default '',
  candidate_sku text,
  match_reason text not null check (
    match_reason in ('sku', 'model_number', 'title', 'official_url', 'image_similarity')
  ),
  confidence_score integer not null check (confidence_score between 1 and 100),
  status text not null default 'pending_review' check (
    status in ('pending_review', 'confirmed_duplicate_merged', 'kept_separate', 'dismissed')
  ),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_pim_duplicates_brand_status on public.pim_duplicate_candidates(brand_id, status);

alter table public.pim_duplicate_candidates enable row level security;

drop policy if exists "pim_duplicates_owner_or_admin" on public.pim_duplicate_candidates;
create policy "pim_duplicates_owner_or_admin"
  on public.pim_duplicate_candidates for all
  using (
    exists (select 1 from public.brands b where b.id = pim_duplicate_candidates.brand_id and (b.owner_id = auth.uid() or public.is_admin()))
  )
  with check (
    exists (select 1 from public.brands b where b.id = pim_duplicate_candidates.brand_id and (b.owner_id = auth.uid() or public.is_admin()))
  );

-- 6. Scheduled Feeds & Approved Merchant API Sources
create table if not exists public.pim_feeds (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  feed_name text not null check (char_length(trim(feed_name)) >= 2),
  source_type text not null check (source_type in ('scheduled_feed', 'merchant_api')),
  feed_url text not null check (feed_url ~ '^https://'),
  schedule_cron text not null default '0 */6 * * *',
  is_approved_source boolean not null default false,
  is_active boolean not null default false,
  last_sync_at timestamptz,
  last_status text,
  last_error text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pim_feeds_brand on public.pim_feeds(brand_id);

drop trigger if exists trg_pim_feeds_updated_at on public.pim_feeds;
create trigger trg_pim_feeds_updated_at
  before update on public.pim_feeds
  for each row execute function public.set_updated_at();

alter table public.pim_feeds enable row level security;

drop policy if exists "pim_feeds_owner_or_admin" on public.pim_feeds;
create policy "pim_feeds_owner_or_admin"
  on public.pim_feeds for all
  using (
    exists (select 1 from public.brands b where b.id = pim_feeds.brand_id and (b.owner_id = auth.uid() or public.is_admin()))
  )
  with check (
    exists (select 1 from public.brands b where b.id = pim_feeds.brand_id and (b.owner_id = auth.uid() or public.is_admin()))
  );

-- 7. Synchronization Logs & Product History
create table if not exists public.pim_sync_logs (
  id uuid primary key default gen_random_uuid(),
  feed_id uuid references public.pim_feeds(id) on delete set null,
  brand_id uuid not null references public.brands(id) on delete cascade,
  trigger_mode text not null default 'manual' check (trigger_mode in ('manual', 'scheduled_feed', 'merchant_api')),
  items_checked integer not null default 0,
  prices_updated integer not null default 0,
  availability_updated integer not null default 0,
  broken_urls_detected integer not null default 0,
  status text not null default 'running' check (status in ('running', 'success', 'partial', 'failed')),
  error_details jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists idx_pim_sync_logs_brand on public.pim_sync_logs(brand_id, started_at desc);

alter table public.pim_sync_logs enable row level security;

drop policy if exists "pim_sync_logs_owner_or_admin" on public.pim_sync_logs;
create policy "pim_sync_logs_owner_or_admin"
  on public.pim_sync_logs for select
  using (
    exists (select 1 from public.brands b where b.id = pim_sync_logs.brand_id and (b.owner_id = auth.uid() or public.is_admin()))
  );

create table if not exists public.product_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  changed_by uuid references public.profiles(id) on delete set null,
  change_source text not null default 'manual' check (
    change_source in ('manual', 'bulk_import', 'feed_sync', 'ai_approved', 'admin')
  ),
  previous_price_cents integer,
  new_price_cents integer,
  previous_availability text,
  new_availability text,
  previous_description text,
  new_description text,
  previous_image_url text,
  new_image_url text,
  synced_at timestamptz not null default now()
);

create index if not exists idx_product_history_product on public.product_history(product_id, synced_at desc);
create index if not exists idx_product_history_brand on public.product_history(brand_id, synced_at desc);

alter table public.product_history enable row level security;

drop policy if exists "product_history_owner_or_admin" on public.product_history;
create policy "product_history_owner_or_admin"
  on public.product_history for select
  using (
    exists (select 1 from public.brands b where b.id = product_history.brand_id and (b.owner_id = auth.uid() or public.is_admin()))
  );
