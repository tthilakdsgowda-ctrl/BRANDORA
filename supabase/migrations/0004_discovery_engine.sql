-- ============================================================================
-- BRANDORA — Phase 5 Migration 0004: Global Discovery Engine Enhancements
-- ============================================================================

-- 1. Enable pg_trgm for fast partial matching (e.g. ILIKE '%term%' & similarity)
create extension if not exists pg_trgm;

create index if not exists idx_brands_name_trgm
  on public.brands using gin (name gin_trgm_ops);
create index if not exists idx_brands_country_trgm
  on public.brands using gin (country gin_trgm_ops);
create index if not exists idx_products_title_trgm
  on public.products using gin (title gin_trgm_ops);

-- 2. Verified Multi-Seller Product Offers (Strict same-variant comparison)
create table if not exists public.product_offers (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  seller_name text not null,
  seller_type text not null check (seller_type in ('official', 'authorized')),
  variant_sku text not null,
  variant_label text not null default 'Standard',
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  availability text not null default 'in_stock' check (availability in ('in_stock', 'out_of_stock', 'limited_edition', 'pre_order')),
  official_url text not null check (official_url ~ '^https?://'),
  is_verified boolean not null default false,
  last_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, seller_name, variant_sku)
);

create index if not exists idx_product_offers_product on public.product_offers(product_id, variant_sku);

create trigger trg_product_offers_updated_at
  before update on public.product_offers
  for each row execute function public.set_updated_at();

alter table public.product_offers enable row level security;

create policy "product_offers_public_read_verified"
  on public.product_offers for select
  using (
    (
      is_verified = true
      and exists (
        select 1 from public.products p
        join public.brands b on b.id = p.brand_id
        where p.id = product_id
          and p.listing_status = 'published'
          and b.approval_status = 'approved'
      )
    )
    or exists (
      select 1 from public.products p
      where p.id = product_id and public.owns_brand(p.brand_id)
    )
    or public.is_admin()
  );

create policy "product_offers_manage_owner_or_admin"
  on public.product_offers for all
  using (
    exists (
      select 1 from public.products p
      where p.id = product_id and (public.owns_brand(p.brand_id) or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.products p
      where p.id = product_id and (public.owns_brand(p.brand_id) or public.is_admin())
    )
  );

-- 3. Privacy-Respecting Discovery Events (Search queries, views, clicks, favourites)
create table if not exists public.discovery_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (
    event_type in (
      'search_query',
      'search_result_click',
      'brand_view',
      'product_view',
      'official_website_click',
      'favourite_action'
    )
  ),
  search_query text,
  brand_id uuid references public.brands(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  session_fingerprint text not null,
  dedup_bucket timestamptz not null default date_trunc('hour', now()),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_discovery_events_type_time
  on public.discovery_events(event_type, created_at desc);
create index if not exists idx_discovery_events_brand
  on public.discovery_events(brand_id) where brand_id is not null;
create index if not exists idx_discovery_events_product
  on public.discovery_events(product_id) where product_id is not null;

alter table public.discovery_events enable row level security;

create policy "discovery_events_admin_read"
  on public.discovery_events for select
  using (public.is_admin() or public.owns_brand(brand_id));

create or replace function public.record_discovery_event(
  p_event_type text,
  p_session_fingerprint text,
  p_search_query text default null,
  p_brand_id uuid default null,
  p_product_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Hourly deduplication for view/click inflation protection (search_query logged per unique query/hour)
  if p_event_type in ('brand_view', 'product_view', 'official_website_click') then
    if exists (
      select 1 from public.discovery_events
      where event_type = p_event_type
        and session_fingerprint = p_session_fingerprint
        and dedup_bucket = date_trunc('hour', now())
        and brand_id is not distinct from p_brand_id
        and product_id is not distinct from p_product_id
    ) then
      return false;
    end if;
  end if;

  insert into public.discovery_events (
    event_type, search_query, brand_id, product_id,
    session_fingerprint, dedup_bucket, metadata
  )
  values (
    p_event_type,
    left(coalesce(p_search_query, ''), 200),
    p_brand_id,
    p_product_id,
    p_session_fingerprint,
    date_trunc('hour', now()),
    coalesce(p_metadata, '{}'::jsonb)
  );

  return true;
end;
$$;
