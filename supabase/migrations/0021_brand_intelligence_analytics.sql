-- ============================================================================
-- BRANDORA Phase 24: Global Brand Intelligence & Competitor Analytics
-- Connects directly to profiles, brands, products, categories, favourites,
-- discovery_events, subscriptions, and audit_logs with strict RLS.
-- ============================================================================

-- 1. Core Analytics Events table (Privacy-conscious, deduplicated, bot-filtered)
create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (
    event_type in (
      'brand_profile_viewed',
      'product_viewed',
      'website_outbound_click',
      'product_saved',
      'brand_followed',
      'category_viewed',
      'search_performed',
      'search_result_click'
    )
  ),
  brand_id uuid references public.brands(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  anonymous_session_id text not null,
  country_code text,
  source text not null default 'web',
  campaign_id text,
  metadata jsonb not null default '{}'::jsonb,
  dedup_bucket timestamptz not null default date_trunc('hour', now()),
  is_duplicate boolean not null default false,
  is_bot_suspected boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_analytics_events_type_time on public.analytics_events(event_type, created_at desc);
create index if not exists idx_analytics_events_brand_time on public.analytics_events(brand_id, created_at desc) where brand_id is not null;
create index if not exists idx_analytics_events_product_time on public.analytics_events(product_id, created_at desc) where product_id is not null;
create index if not exists idx_analytics_events_cat_time on public.analytics_events(category_id, created_at desc) where category_id is not null;
create index if not exists idx_analytics_events_country_time on public.analytics_events(country_code, created_at desc) where country_code is not null;

alter table public.analytics_events enable row level security;

drop policy if exists "analytics_events_owner_or_admin" on public.analytics_events;
create policy "analytics_events_owner_or_admin"
  on public.analytics_events for select
  using (
    public.is_admin()
    or (brand_id is not null and public.owns_brand(brand_id))
  );

-- 2. Daily Brand Metrics Rollup Table
create table if not exists public.daily_brand_metrics (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  metric_date date not null,
  profile_views integer not null default 0 check (profile_views >= 0),
  product_views integer not null default 0 check (product_views >= 0),
  unique_sessions integer not null default 0 check (unique_sessions >= 0),
  outbound_clicks integer not null default 0 check (outbound_clicks >= 0),
  follows integer not null default 0 check (follows >= 0),
  saves integer not null default 0 check (saves >= 0),
  updated_at timestamptz not null default now(),
  unique (brand_id, metric_date)
);

create index if not exists idx_daily_brand_metrics_lookup on public.daily_brand_metrics(brand_id, metric_date desc);

alter table public.daily_brand_metrics enable row level security;

drop policy if exists "daily_brand_metrics_owner_or_admin" on public.daily_brand_metrics;
create policy "daily_brand_metrics_owner_or_admin"
  on public.daily_brand_metrics for select
  using (public.owns_brand(brand_id) or public.is_admin());

-- 3. Daily Product Metrics Rollup Table
create table if not exists public.daily_product_metrics (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  metric_date date not null,
  product_impressions integer not null default 0 check (product_impressions >= 0),
  product_views integer not null default 0 check (product_views >= 0),
  unique_sessions integer not null default 0 check (unique_sessions >= 0),
  outbound_clicks integer not null default 0 check (outbound_clicks >= 0),
  saves integer not null default 0 check (saves >= 0),
  updated_at timestamptz not null default now(),
  unique (product_id, metric_date)
);

create index if not exists idx_daily_product_metrics_lookup on public.daily_product_metrics(brand_id, metric_date desc);

alter table public.daily_product_metrics enable row level security;

drop policy if exists "daily_product_metrics_owner_or_admin" on public.daily_product_metrics;
create policy "daily_product_metrics_owner_or_admin"
  on public.daily_product_metrics for select
  using (public.owns_brand(brand_id) or public.is_admin());

-- 4. Category Metrics Rollup Table
create table if not exists public.category_metrics (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  metric_date date not null,
  views integer not null default 0 check (views >= 0),
  searches integer not null default 0 check (searches >= 0),
  engagement_count integer not null default 0 check (engagement_count >= 0),
  updated_at timestamptz not null default now(),
  unique (category_id, metric_date)
);

create index if not exists idx_category_metrics_date on public.category_metrics(metric_date desc, category_id);

alter table public.category_metrics enable row level security;

drop policy if exists "category_metrics_read_auth" on public.category_metrics;
create policy "category_metrics_read_auth"
  on public.category_metrics for select
  using (auth.uid() is not null);

-- 5. Country Metrics Rollup Table (supports per-brand and platform-wide NULL brand_id)
create table if not exists public.country_metrics (
  id uuid primary key default gen_random_uuid(),
  country_code text not null,
  brand_id uuid references public.brands(id) on delete cascade,
  metric_date date not null,
  profile_views integer not null default 0 check (profile_views >= 0),
  product_views integer not null default 0 check (product_views >= 0),
  outbound_clicks integer not null default 0 check (outbound_clicks >= 0),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_country_metrics_brand_date
  on public.country_metrics(country_code, brand_id, metric_date) where brand_id is not null;
create unique index if not exists uq_country_metrics_platform_date
  on public.country_metrics(country_code, metric_date) where brand_id is null;
create index if not exists idx_country_metrics_date on public.country_metrics(metric_date desc, country_code);

alter table public.country_metrics enable row level security;

drop policy if exists "country_metrics_owner_or_admin" on public.country_metrics;
create policy "country_metrics_owner_or_admin"
  on public.country_metrics for select
  using (
    public.is_admin()
    or (brand_id is not null and public.owns_brand(brand_id))
    or (brand_id is null and auth.uid() is not null)
  );

-- 6. Search Trends Aggregated Table
create table if not exists public.search_trends_aggregated (
  id uuid primary key default gen_random_uuid(),
  normalized_search_term text not null,
  category_id uuid references public.categories(id) on delete set null,
  metric_date date not null,
  search_count integer not null default 0 check (search_count >= 0),
  result_count integer not null default 0 check (result_count >= 0),
  engagement_count integer not null default 0 check (engagement_count >= 0),
  product_view_count integer not null default 0 check (product_view_count >= 0),
  updated_at timestamptz not null default now(),
  unique (normalized_search_term, metric_date)
);

create index if not exists idx_search_trends_date on public.search_trends_aggregated(metric_date desc, search_count desc);

alter table public.search_trends_aggregated enable row level security;

drop policy if exists "search_trends_read_threshold" on public.search_trends_aggregated;
create policy "search_trends_read_threshold"
  on public.search_trends_aggregated for select
  using (public.is_admin() or (auth.uid() is not null and search_count >= 3));

-- 7. Competitor Public Profiles (Strictly public metadata + verification provenance)
create table if not exists public.competitor_public_profiles (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete set null,
  brand_name text not null check (char_length(trim(brand_name)) >= 2),
  website_url text not null check (website_url ~ '^https?://'),
  category text not null default 'General',
  industry text not null default 'Consumer Brands',
  country text not null default 'Global',
  public_description text not null default '',
  product_count integer not null default 0 check (product_count >= 0),
  social_links_count integer not null default 0 check (social_links_count >= 0),
  source_name text not null default 'BRANDORA Public Directory',
  source_url text not null check (source_url ~ '^https?://'),
  captured_at timestamptz not null default now(),
  last_verified_at timestamptz not null default now()
);

create index if not exists idx_competitor_public_filters on public.competitor_public_profiles(category, country);

alter table public.competitor_public_profiles enable row level security;

drop policy if exists "competitor_public_read" on public.competitor_public_profiles;
create policy "competitor_public_read"
  on public.competitor_public_profiles for select
  using (true);

drop policy if exists "competitor_public_admin_manage" on public.competitor_public_profiles;
create policy "competitor_public_admin_manage"
  on public.competitor_public_profiles for all
  using (public.is_admin())
  with check (public.is_admin());

-- 8. Benchmark Cohorts (Minimum cohort threshold enforced)
create table if not exists public.benchmark_cohorts (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  category_slug text not null default 'all',
  country_code text not null default 'GLOBAL',
  metric_period text not null default '30d',
  cohort_size integer not null check (cohort_size >= 0),
  min_cohort_threshold integer not null default 5 check (min_cohort_threshold >= 3),
  aggregated_metrics jsonb not null default '{}'::jsonb,
  computed_at timestamptz not null default now(),
  unique (category_slug, country_code, metric_period)
);

alter table public.benchmark_cohorts enable row level security;

drop policy if exists "benchmark_cohorts_privacy_read" on public.benchmark_cohorts;
create policy "benchmark_cohorts_privacy_read"
  on public.benchmark_cohorts for select
  using (
    public.is_admin()
    or (auth.uid() is not null and cohort_size >= min_cohort_threshold)
  );

drop policy if exists "benchmark_cohorts_admin_manage" on public.benchmark_cohorts;
create policy "benchmark_cohorts_admin_manage"
  on public.benchmark_cohorts for all
  using (public.is_admin())
  with check (public.is_admin());

-- 9. Report Exports (CSV & PDF download audit with expiry)
create table if not exists public.report_exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete cascade,
  report_type text not null,
  format text not null check (format in ('csv', 'pdf')),
  date_range_label text not null default '30d',
  file_path text not null,
  download_token text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_report_exports_user on public.report_exports(user_id, created_at desc);

alter table public.report_exports enable row level security;

drop policy if exists "report_exports_own_or_admin" on public.report_exports;
create policy "report_exports_own_or_admin"
  on public.report_exports for select
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "report_exports_own_insert" on public.report_exports;
create policy "report_exports_own_insert"
  on public.report_exports for insert
  with check (user_id = auth.uid());

-- 10. Configurable Premium Analytics Access Tiers
create table if not exists public.analytics_plan_configs (
  plan_key text primary key check (
    plan_key in ('free', 'growth', 'pro', 'professional', 'business', 'enterprise')
  ),
  display_name text not null,
  historical_days_limit integer not null default 30 check (historical_days_limit >= 7),
  export_enabled boolean not null default false,
  benchmarking_enabled boolean not null default false,
  competitor_discovery_enabled boolean not null default true,
  max_tracked_products integer not null default 10,
  allowed_metrics jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.analytics_plan_configs enable row level security;

drop policy if exists "analytics_plan_configs_public_read" on public.analytics_plan_configs;
create policy "analytics_plan_configs_public_read"
  on public.analytics_plan_configs for select
  using (is_active = true or public.is_admin());

drop policy if exists "analytics_plan_configs_admin_manage" on public.analytics_plan_configs;
create policy "analytics_plan_configs_admin_manage"
  on public.analytics_plan_configs for all
  using (public.is_admin())
  with check (public.is_admin());

insert into public.analytics_plan_configs (
  plan_key, display_name, historical_days_limit, export_enabled, benchmarking_enabled, competitor_discovery_enabled, max_tracked_products, allowed_metrics
)
values
  ('free', 'Free Analytics', 30, false, false, true, 10, '["profile_views","product_views","outbound_clicks","saves","follows"]'::jsonb),
  ('growth', 'Growth Analytics', 90, true, false, true, 100, '["profile_views","product_views","outbound_clicks","saves","follows","country","category"]'::jsonb),
  ('pro', 'Pro Analytics', 180, true, true, true, 250, '["profile_views","product_views","outbound_clicks","saves","follows","country","category","search_trends","benchmarking"]'::jsonb),
  ('professional', 'Professional BI', 365, true, true, true, 1000, '["all"]'::jsonb),
  ('business', 'Business BI', 365, true, true, true, 1000, '["all"]'::jsonb),
  ('enterprise', 'Enterprise Intelligence', 1825, true, true, true, 10000, '["all"]'::jsonb)
on conflict (plan_key) do nothing;

-- 11. Atomic Analytics Event Ingestion & Daily Rollup RPC
create or replace function public.record_intelligence_event(
  p_event_type text,
  p_session_id text,
  p_brand_id uuid default null,
  p_product_id uuid default null,
  p_category_id uuid default null,
  p_country_code text default null,
  p_source text default 'web',
  p_campaign_id text default null,
  p_search_query text default null,
  p_result_count integer default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_bucket timestamptz := date_trunc('hour', now());
  v_is_dup boolean := false;
  v_is_new_session boolean := false;
  v_norm_term text;
  v_country text := coalesce(nullif(upper(trim(p_country_code)), ''), 'GLOBAL');
begin
  if p_event_type in ('brand_profile_viewed', 'product_viewed', 'website_outbound_click', 'category_viewed') then
    select exists(
      select 1 from public.analytics_events
      where event_type = p_event_type
        and anonymous_session_id = p_session_id
        and dedup_bucket = v_bucket
        and brand_id is not distinct from p_brand_id
        and product_id is not distinct from p_product_id
        and category_id is not distinct from p_category_id
    ) into v_is_dup;
  end if;

  if p_brand_id is not null and not v_is_dup then
    select not exists(
      select 1 from public.analytics_events
      where brand_id = p_brand_id
        and anonymous_session_id = p_session_id
        and created_at >= v_today::timestamptz
    ) into v_is_new_session;
  end if;

  insert into public.analytics_events (
    event_type, brand_id, product_id, category_id, anonymous_session_id,
    country_code, source, campaign_id, metadata, dedup_bucket, is_duplicate
  )
  values (
    p_event_type, p_brand_id, p_product_id, p_category_id, p_session_id,
    v_country, left(coalesce(p_source, 'web'), 40), p_campaign_id,
    jsonb_build_object('search_query', left(coalesce(p_search_query, ''), 120), 'result_count', p_result_count),
    v_bucket, v_is_dup
  );

  if v_is_dup then
    return false;
  end if;

  -- Update daily_brand_metrics rollup
  if p_brand_id is not null then
    insert into public.daily_brand_metrics (
      brand_id, metric_date, profile_views, product_views, unique_sessions, outbound_clicks, follows, saves
    )
    values (
      p_brand_id,
      v_today,
      case when p_event_type = 'brand_profile_viewed' then 1 else 0 end,
      case when p_event_type = 'product_viewed' then 1 else 0 end,
      case when v_is_new_session then 1 else 0 end,
      case when p_event_type = 'website_outbound_click' then 1 else 0 end,
      case when p_event_type = 'brand_followed' then 1 else 0 end,
      case when p_event_type = 'product_saved' then 1 else 0 end
    )
    on conflict (brand_id, metric_date) do update set
      profile_views = daily_brand_metrics.profile_views + excluded.profile_views,
      product_views = daily_brand_metrics.product_views + excluded.product_views,
      unique_sessions = daily_brand_metrics.unique_sessions + excluded.unique_sessions,
      outbound_clicks = daily_brand_metrics.outbound_clicks + excluded.outbound_clicks,
      follows = daily_brand_metrics.follows + excluded.follows,
      saves = daily_brand_metrics.saves + excluded.saves,
      updated_at = now();
  end if;

  -- Update daily_product_metrics rollup
  if p_product_id is not null and p_brand_id is not null then
    insert into public.daily_product_metrics (
      product_id, brand_id, metric_date, product_views, unique_sessions, outbound_clicks, saves
    )
    values (
      p_product_id,
      p_brand_id,
      v_today,
      case when p_event_type = 'product_viewed' then 1 else 0 end,
      case when v_is_new_session then 1 else 0 end,
      case when p_event_type = 'website_outbound_click' then 1 else 0 end,
      case when p_event_type = 'product_saved' then 1 else 0 end
    )
    on conflict (product_id, metric_date) do update set
      product_views = daily_product_metrics.product_views + excluded.product_views,
      unique_sessions = daily_product_metrics.unique_sessions + excluded.unique_sessions,
      outbound_clicks = daily_product_metrics.outbound_clicks + excluded.outbound_clicks,
      saves = daily_product_metrics.saves + excluded.saves,
      updated_at = now();
  end if;

  -- Update country_metrics rollup (brand-level & platform-level)
  if p_event_type in ('brand_profile_viewed', 'product_viewed', 'website_outbound_click') then
    if p_brand_id is not null then
      insert into public.country_metrics (country_code, brand_id, metric_date, profile_views, product_views, outbound_clicks)
      values (
        v_country, p_brand_id, v_today,
        case when p_event_type = 'brand_profile_viewed' then 1 else 0 end,
        case when p_event_type = 'product_viewed' then 1 else 0 end,
        case when p_event_type = 'website_outbound_click' then 1 else 0 end
      )
      on conflict (country_code, brand_id, metric_date) where brand_id is not null do update set
        profile_views = country_metrics.profile_views + excluded.profile_views,
        product_views = country_metrics.product_views + excluded.product_views,
        outbound_clicks = country_metrics.outbound_clicks + excluded.outbound_clicks,
        updated_at = now();
    end if;

    insert into public.country_metrics (country_code, brand_id, metric_date, profile_views, product_views, outbound_clicks)
    values (
      v_country, null, v_today,
      case when p_event_type = 'brand_profile_viewed' then 1 else 0 end,
      case when p_event_type = 'product_viewed' then 1 else 0 end,
      case when p_event_type = 'website_outbound_click' then 1 else 0 end
    )
    on conflict (country_code, metric_date) where brand_id is null do update set
      profile_views = country_metrics.profile_views + excluded.profile_views,
      product_views = country_metrics.product_views + excluded.product_views,
      outbound_clicks = country_metrics.outbound_clicks + excluded.outbound_clicks,
      updated_at = now();
  end if;

  -- Update category_metrics rollup
  if p_category_id is not null then
    insert into public.category_metrics (category_id, metric_date, views, searches, engagement_count)
    values (
      p_category_id, v_today,
      case when p_event_type in ('category_viewed', 'product_viewed') then 1 else 0 end,
      case when p_event_type = 'search_performed' then 1 else 0 end,
      case when p_event_type in ('website_outbound_click', 'product_saved', 'search_result_click') then 1 else 0 end
    )
    on conflict (category_id, metric_date) do update set
      views = category_metrics.views + excluded.views,
      searches = category_metrics.searches + excluded.searches,
      engagement_count = category_metrics.engagement_count + excluded.engagement_count,
      updated_at = now();
  end if;

  -- Update search_trends_aggregated rollup
  if p_event_type in ('search_performed', 'search_result_click') and p_search_query is not null then
    v_norm_term := lower(trim(regexp_replace(p_search_query, '\s+', ' ', 'g')));
    if char_length(v_norm_term) >= 2 then
      insert into public.search_trends_aggregated (
        normalized_search_term, category_id, metric_date, search_count, result_count, engagement_count
      )
      values (
        left(v_norm_term, 100), p_category_id, v_today,
        case when p_event_type = 'search_performed' then 1 else 0 end,
        coalesce(p_result_count, 0),
        case when p_event_type = 'search_result_click' then 1 else 0 end
      )
      on conflict (normalized_search_term, metric_date) do update set
        search_count = search_trends_aggregated.search_count + excluded.search_count,
        result_count = case when p_result_count is not null then p_result_count else search_trends_aggregated.result_count end,
        engagement_count = search_trends_aggregated.engagement_count + excluded.engagement_count,
        updated_at = now();
    end if;
  end if;

  return true;
end;
$$;
