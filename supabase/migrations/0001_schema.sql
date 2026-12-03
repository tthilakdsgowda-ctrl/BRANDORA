-- ============================================================================
-- BRANDORA — Phase 4 Migration 0001: Core Schema, Constraints, Indexes & RPCs
-- ============================================================================

create extension if not exists "pgcrypto";

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. PROFILES (1:1 with auth.users)
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  avatar_url text,
  role text not null default 'customer' check (role in ('customer', 'brand_owner', 'admin')),
  preferred_currency text not null default 'USD' check (char_length(preferred_currency) = 3),
  region text not null default 'Global',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_profiles_role on public.profiles(role);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Prevent any non-admin from elevating their own or anyone else's role to 'admin'
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_is_admin boolean;
begin
  if new.role is distinct from old.role then
    select exists(
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    ) into caller_is_admin;

    if not coalesce(caller_is_admin, false) then
      raise exception 'Unauthorized: role changes require administrator privileges';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_profiles_prevent_role_escalation
  before update on public.profiles
  for each row execute function public.prevent_role_self_escalation();

-- Auto-create profile on Supabase Auth signup (never trusts 'admin' from metadata)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
  safe_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'requested_role', 'customer');
  if requested_role = 'brand_owner' then
    safe_role := 'brand_owner';
  else
    safe_role := 'customer';
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    safe_role
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. CATEGORIES
-- ----------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. BRANDS
-- ----------------------------------------------------------------------------
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (char_length(trim(name)) >= 2),
  tagline text not null default '',
  description text not null default '',
  country text not null,
  founded_year smallint check (founded_year is null or (founded_year >= 1800 and founded_year <= 2100)),
  official_url text not null check (official_url ~ '^https?://'),
  logo_url text,
  cover_url text,
  social_links jsonb not null default '{}'::jsonb,
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected', 'suspended')),
  is_verified boolean not null default false,
  is_trending boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_verified_requires_approved check (not is_verified or approval_status = 'approved')
);

create index idx_brands_owner on public.brands(owner_id);
create index idx_brands_status on public.brands(approval_status);
create index idx_brands_country on public.brands(country);
create index idx_brands_search on public.brands using gin (to_tsvector('english', name || ' ' || tagline || ' ' || country));

create trigger trg_brands_updated_at
  before update on public.brands
  for each row execute function public.set_updated_at();

-- Enforce that only admins can set approval_status = 'approved' or is_verified = true
create or replace function public.enforce_brand_moderation_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_is_admin boolean;
begin
  select exists(
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) into caller_is_admin;

  if tg_op = 'INSERT' then
    if not coalesce(caller_is_admin, false) then
      new.approval_status := 'pending';
      new.is_verified := false;
    end if;
  elsif tg_op = 'UPDATE' then
    if not coalesce(caller_is_admin, false) then
      if new.approval_status is distinct from old.approval_status then
        raise exception 'Only administrators can change brand approval_status';
      end if;
      if new.is_verified is distinct from old.is_verified then
        raise exception 'Only administrators can change brand verification status';
      end if;
    end if;
  end if;

  if new.is_verified and new.approval_status <> 'approved' then
    raise exception 'Unapproved brands cannot be marked as verified';
  end if;

  return new;
end;
$$;

create trigger trg_brands_moderation_integrity
  before insert or update on public.brands
  for each row execute function public.enforce_brand_moderation_integrity();

-- ----------------------------------------------------------------------------
-- 4. BRAND_CATEGORIES
-- ----------------------------------------------------------------------------
create table public.brand_categories (
  brand_id uuid not null references public.brands(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (brand_id, category_id)
);

create index idx_brand_categories_category on public.brand_categories(category_id);

-- ----------------------------------------------------------------------------
-- 5. PRODUCTS
-- ----------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(trim(title)) >= 2),
  description text not null default '',
  price_cents integer not null check (price_cents >= 0),
  original_price_cents integer check (original_price_cents is null or original_price_cents >= price_cents),
  currency text not null default 'USD' check (char_length(currency) = 3),
  official_store_url text not null check (official_store_url ~ '^https?://'),
  availability text not null default 'in_stock' check (availability in ('in_stock', 'out_of_stock', 'limited_edition', 'pre_order')),
  listing_status text not null default 'pending' check (listing_status in ('draft', 'pending', 'published', 'archived', 'rejected')),
  specs jsonb not null default '[]'::jsonb,
  offers jsonb not null default '[]'::jsonb,
  is_featured boolean not null default false,
  is_trending boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_products_brand on public.products(brand_id);
create index idx_products_category on public.products(category_id);
create index idx_products_status on public.products(listing_status);
create index idx_products_price on public.products(price_cents);
create index idx_products_search on public.products using gin (to_tsvector('english', title || ' ' || description));

create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. PRODUCT_IMAGES
-- ----------------------------------------------------------------------------
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null,
  public_url text not null,
  alt_text text not null default '',
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_product_images_product on public.product_images(product_id);

create trigger trg_product_images_updated_at
  before update on public.product_images
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. FAVOURITES (Brands OR Products, XOR enforced)
-- ----------------------------------------------------------------------------
create table public.favourites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_favourite_xor check ((brand_id is not null) <> (product_id is not null))
);

create unique index uq_fav_user_brand on public.favourites(user_id, brand_id) where brand_id is not null;
create unique index uq_fav_user_product on public.favourites(user_id, product_id) where product_id is not null;
create index idx_favourites_user on public.favourites(user_id);

create trigger trg_favourites_updated_at
  before update on public.favourites
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. CAMPAIGNS
-- ----------------------------------------------------------------------------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  advertiser_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  budget_cents integer not null check (budget_cents >= 10000),
  spent_cents integer not null default 0 check (spent_cents >= 0),
  start_date timestamptz not null,
  end_date timestamptz not null,
  campaign_status text not null default 'draft' check (campaign_status in ('draft', 'active', 'paused', 'completed', 'cancelled')),
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_campaign_dates check (end_date > start_date)
);

create index idx_campaigns_brand on public.campaigns(brand_id);
create index idx_campaigns_advertiser on public.campaigns(advertiser_id);
create index idx_campaigns_status on public.campaigns(campaign_status, approval_status);

create trigger trg_campaigns_updated_at
  before update on public.campaigns
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. ADVERTISEMENTS (Always marked is_sponsored = true)
-- ----------------------------------------------------------------------------
create table public.advertisements (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  format text not null check (format in ('banner', 'brand_card', 'product_card', 'spotlight')),
  placement text not null check (placement in ('homepage', 'category', 'brand', 'product', 'search')),
  target_category_id uuid references public.categories(id) on delete set null,
  target_brand_id uuid references public.brands(id) on delete set null,
  target_product_id uuid references public.products(id) on delete set null,
  headline text not null check (char_length(trim(headline)) >= 2),
  creative_url text,
  target_url text not null check (target_url ~ '^https?://'),
  is_sponsored boolean not null default true check (is_sponsored = true),
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_ads_campaign on public.advertisements(campaign_id);
create index idx_ads_placement on public.advertisements(placement, approval_status);

create trigger trg_advertisements_updated_at
  before update on public.advertisements
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. SUBSCRIPTIONS
-- ----------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'premium', 'featured')),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'annual')),
  status text not null default 'active' check (status in ('active', 'past_due', 'cancelled', 'trialing')),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz,
  external_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_subscriptions_brand on public.subscriptions(brand_id);
create index idx_subscriptions_owner on public.subscriptions(owner_id);

create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. PAYMENTS (Immutable to ordinary users)
-- ----------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  brand_id uuid references public.brands(id) on delete set null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  campaign_id uuid references public.campaigns(id) on delete set null,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  payment_type text not null check (payment_type in ('subscription', 'advertising')),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'refunded')),
  provider_reference text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_payments_user on public.payments(user_id);
create index idx_payments_brand on public.payments(brand_id);
create index idx_payments_status on public.payments(status);

create trigger trg_payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 12 & 13. CLICKS & IMPRESSIONS (With anti-duplication fingerprint buckets)
-- ----------------------------------------------------------------------------
create table public.clicks (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('product', 'brand_website', 'advertisement')),
  product_id uuid references public.products(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete cascade,
  advertisement_id uuid references public.advertisements(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  session_fingerprint text not null,
  dedup_bucket timestamptz not null default date_trunc('hour', now()),
  referrer text,
  created_at timestamptz not null default now()
);

create unique index uq_clicks_dedup_product
  on public.clicks(session_fingerprint, product_id, dedup_bucket)
  where target_type = 'product' and product_id is not null;
create unique index uq_clicks_dedup_brand
  on public.clicks(session_fingerprint, brand_id, dedup_bucket)
  where target_type = 'brand_website' and brand_id is not null;
create unique index uq_clicks_dedup_ad
  on public.clicks(session_fingerprint, advertisement_id, dedup_bucket)
  where target_type = 'advertisement' and advertisement_id is not null;
create index idx_clicks_campaign on public.clicks(campaign_id, created_at);

create table public.impressions (
  id uuid primary key default gen_random_uuid(),
  advertisement_id uuid not null references public.advertisements(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  placement text not null,
  user_id uuid references public.profiles(id) on delete set null,
  session_fingerprint text not null,
  dedup_bucket timestamptz not null default date_trunc('hour', now()),
  created_at timestamptz not null default now()
);

create unique index uq_impressions_dedup
  on public.impressions(session_fingerprint, advertisement_id, dedup_bucket);
create index idx_impressions_campaign on public.impressions(campaign_id, created_at);

-- Deduplicated analytics recording RPCs
create or replace function public.record_click_event(
  p_target_type text,
  p_product_id uuid,
  p_brand_id uuid,
  p_advertisement_id uuid,
  p_campaign_id uuid,
  p_session_fingerprint text,
  p_referrer text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.clicks (
    target_type, product_id, brand_id, advertisement_id, campaign_id,
    user_id, session_fingerprint, dedup_bucket, referrer
  )
  values (
    p_target_type, p_product_id, p_brand_id, p_advertisement_id, p_campaign_id,
    auth.uid(), p_session_fingerprint, date_trunc('hour', now()), p_referrer
  )
  on conflict do nothing;

  return found;
end;
$$;

create or replace function public.record_impression_event(
  p_advertisement_id uuid,
  p_campaign_id uuid,
  p_placement text,
  p_session_fingerprint text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.impressions (
    advertisement_id, campaign_id, placement, user_id, session_fingerprint, dedup_bucket
  )
  values (
    p_advertisement_id, p_campaign_id, p_placement, auth.uid(), p_session_fingerprint, date_trunc('hour', now())
  )
  on conflict do nothing;

  return found;
end;
$$;

-- ----------------------------------------------------------------------------
-- 14. REVIEWS
-- ----------------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  title text not null check (char_length(trim(title)) >= 2),
  body text not null check (char_length(trim(body)) >= 5),
  status text not null default 'published' check (status in ('published', 'flagged', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create index idx_reviews_product on public.reviews(product_id, status);

create trigger trg_reviews_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 15. NOTIFICATIONS
-- ----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  link_url text,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_notifications_user_unread on public.notifications(user_id, is_read);

create trigger trg_notifications_updated_at
  before update on public.notifications
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 16. BRAND_VERIFICATION_REQUESTS
-- ----------------------------------------------------------------------------
create table public.brand_verification_requests (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  business_registration_number text not null check (char_length(trim(business_registration_number)) >= 2),
  official_domain text not null check (official_domain ~ '^https?://'),
  notes text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_verification_brand on public.brand_verification_requests(brand_id, status);

create trigger trg_verification_updated_at
  before update on public.brand_verification_requests
  for each row execute function public.set_updated_at();
