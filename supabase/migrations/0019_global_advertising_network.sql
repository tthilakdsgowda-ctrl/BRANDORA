-- ============================================================================
-- BRANDORA Phase 22: Global Advertising Network & Self-Service Ad Manager
-- Integrated cleanly with profiles, brands, campaigns, advertisements,
-- payments, tax_settings, impressions, clicks, and audit_logs.
-- ============================================================================

-- 1. Advertiser Accounts (extends profiles; avoids duplicate user accounts)
create table if not exists public.advertiser_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  company_name text not null check (char_length(trim(company_name)) >= 2),
  business_type text not null default 'brand' check (
    business_type in ('brand', 'manufacturer', 'supplier', 'distributor', 'agency', 'merchant', 'other')
  ),
  website_url text not null check (website_url ~ '^https?://'),
  country text not null default 'Global',
  contact_email text not null,
  logo_url text,
  verification_doc_path text,
  tax_id text,
  terms_accepted boolean not null default false,
  terms_accepted_at timestamptz,
  status text not null default 'pending' check (
    status in ('pending', 'under_review', 'approved', 'rejected', 'suspended', 'restricted')
  ),
  moderation_reason text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_advertiser_accounts_status on public.advertiser_accounts(status);

drop trigger if exists trg_advertiser_accounts_updated_at on public.advertiser_accounts;
create trigger trg_advertiser_accounts_updated_at
  before update on public.advertiser_accounts
  for each row execute function public.set_updated_at();

alter table public.advertiser_accounts enable row level security;

drop policy if exists "advertiser_accounts_select_own_or_admin" on public.advertiser_accounts;
create policy "advertiser_accounts_select_own_or_admin"
  on public.advertiser_accounts for select
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "advertiser_accounts_insert_self" on public.advertiser_accounts;
create policy "advertiser_accounts_insert_self"
  on public.advertiser_accounts for insert
  with check (
    user_id = auth.uid()
    and status in ('pending', 'under_review')
  );

drop policy if exists "advertiser_accounts_update_self_or_admin" on public.advertiser_accounts;
create policy "advertiser_accounts_update_self_or_admin"
  on public.advertiser_accounts for update
  using (user_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      user_id = auth.uid()
      and status = (select a.status from public.advertiser_accounts a where a.id = id)
    )
  );

-- 2. Extend ad_pricing_configs for 8 placements, CPC/CPM/flat-rate, budgets & inventory
alter table public.ad_pricing_configs
  add column if not exists pricing_model text not null default 'flat_rate',
  add column if not exists cpc_cents integer not null default 50 check (cpc_cents >= 1),
  add column if not exists cpm_cents integer not null default 800 check (cpm_cents >= 10),
  add column if not exists min_budget_cents integer not null default 3000 check (min_budget_cents >= 500),
  add column if not exists min_duration_days integer not null default 1 check (min_duration_days >= 1),
  add column if not exists max_duration_days integer not null default 365 check (max_duration_days >= 1),
  add column if not exists inventory_limit integer not null default 4 check (inventory_limit >= 1 and inventory_limit <= 50),
  add column if not exists country_pricing_overrides jsonb not null default '{}'::jsonb;

alter table public.ad_pricing_configs drop constraint if exists ad_pricing_configs_pricing_model_check;
alter table public.ad_pricing_configs add constraint ad_pricing_configs_pricing_model_check
  check (pricing_model in ('flat_rate', 'cpc', 'cpm'));

alter table public.ad_pricing_configs drop constraint if exists ad_pricing_configs_placement_check;
alter table public.ad_pricing_configs add constraint ad_pricing_configs_placement_check
  check (
    placement in (
      'homepage',
      'brand',
      'product',
      'category',
      'search',
      'community',
      'country',
      'business_network'
    )
  );

alter table public.ad_pricing_configs drop constraint if exists ad_pricing_configs_format_key_check;
alter table public.ad_pricing_configs add constraint ad_pricing_configs_format_key_check
  check (
    format_key in (
      'homepage_banner',
      'featured_brand',
      'sponsored_product',
      'category_ad',
      'sponsored_search',
      'community_sponsored_post',
      'country_spotlight',
      'business_network_ad',
      'custom_campaign'
    )
  );

insert into public.ad_pricing_configs (
  format_key, label, description, placement, base_price_cents, currency, billing_unit,
  pricing_model, cpc_cents, cpm_cents, min_budget_cents, min_duration_days, max_duration_days,
  inventory_limit, is_custom, is_active, sort_order
)
values
  ('community_sponsored_post', 'Community Sponsored Post', 'Clearly disclosed Sponsored post card inside BRANDORA Community discovery feeds.', 'community', 6000, 'USD', 'month', 'flat_rate', 45, 700, 3000, 1, 180, 3, false, true, 7),
  ('country_spotlight', 'Country-Specific Advertisement', 'Localized Sponsored spotlight across country and regional brand discovery hubs.', 'country', 9000, 'USD', 'month', 'flat_rate', 60, 900, 3000, 1, 365, 4, false, true, 8),
  ('business_network_ad', 'Business Network Advertisement', 'Sponsored B2B supplier, manufacturer, and distributor highlight inside BRANDORA B2B Network.', 'business_network', 12000, 'USD', 'month', 'flat_rate', 80, 1100, 5000, 7, 365, 4, false, true, 9)
on conflict (format_key) do nothing;

-- 3. Extend campaigns & advertisements for standalone advertisers, targeting, frequency caps & 9+ statuses
alter table public.campaigns
  alter column brand_id drop not null,
  add column if not exists advertiser_account_id uuid references public.advertiser_accounts(id) on delete set null,
  add column if not exists description text not null default '',
  add column if not exists pricing_model text not null default 'flat_rate',
  add column if not exists unit_price_cents integer,
  add column if not exists audience_targeting jsonb not null default '{}'::jsonb,
  add column if not exists target_country text,
  add column if not exists frequency_cap_per_session integer not null default 3 check (frequency_cap_per_session >= 1 and frequency_cap_per_session <= 50),
  add column if not exists submitted_for_review_at timestamptz,
  add column if not exists ended_at timestamptz;

alter table public.campaigns drop constraint if exists campaigns_pricing_model_check;
alter table public.campaigns add constraint campaigns_pricing_model_check
  check (pricing_model in ('flat_rate', 'cpc', 'cpm'));

alter table public.campaigns drop constraint if exists campaigns_campaign_status_check;
alter table public.campaigns add constraint campaigns_campaign_status_check check (
  campaign_status in (
    'draft',
    'pending_payment',
    'payment_confirmed',
    'pending_review',
    'under_review',
    'approved',
    'rejected',
    'scheduled',
    'active',
    'paused',
    'completed',
    'cancelled'
  )
);

-- Update activation guard to support 'scheduled' + 'active' strictly requiring approval + confirmed payment
create or replace function public.enforce_campaign_activation_guard()
returns trigger
language plpgsql
as $$
begin
  if new.campaign_status in ('active', 'scheduled')
     and (new.approval_status <> 'approved' or new.payment_status <> 'confirmed') then
    raise exception 'Campaign cannot become active or scheduled until both payment is confirmed and admin approval is granted.';
  end if;

  if new.spent_cents > new.budget_cents and new.pricing_model <> 'flat_rate' then
    new.spent_cents := new.budget_cents;
  end if;

  return new;
end;
$$;

drop policy if exists "campaigns_select_owner_or_admin" on public.campaigns;
create policy "campaigns_select_owner_or_admin"
  on public.campaigns for select
  using (
    advertiser_id = auth.uid()
    or (brand_id is not null and public.owns_brand(brand_id))
    or public.is_admin()
  );

drop policy if exists "campaigns_insert_owner" on public.campaigns;
create policy "campaigns_insert_owner"
  on public.campaigns for insert
  with check (
    auth.uid() = advertiser_id
    and (
      (brand_id is not null and public.owns_brand(brand_id))
      or exists (
        select 1 from public.advertiser_accounts aa
        where aa.user_id = auth.uid()
          and aa.status = 'approved'
          and (advertiser_account_id is null or aa.id = advertiser_account_id)
      )
    )
    and approval_status = 'pending'
    and payment_status = 'unpaid'
    and campaign_status in ('draft', 'pending_payment', 'pending_review')
  );

drop policy if exists "campaigns_update_owner_or_admin" on public.campaigns;
create policy "campaigns_update_owner_or_admin"
  on public.campaigns for update
  using (
    advertiser_id = auth.uid()
    or (brand_id is not null and public.owns_brand(brand_id))
    or public.is_admin()
  )
  with check (
    public.is_admin()
    or (
      (advertiser_id = auth.uid() or (brand_id is not null and public.owns_brand(brand_id)))
      and payment_status = (select c.payment_status from public.campaigns c where c.id = id)
      and approval_status in ('pending', 'approved')
      and (
        campaign_status in ('draft', 'pending_payment', 'pending_review', 'paused', 'completed', 'cancelled')
        or (
          campaign_status in ('active', 'scheduled')
          and approval_status = 'approved'
          and payment_status = 'confirmed'
        )
      )
    )
  );

drop policy if exists "campaigns_delete_owner_draft" on public.campaigns;
create policy "campaigns_delete_owner_draft"
  on public.campaigns for delete
  using (
    public.is_admin()
    or (
      (advertiser_id = auth.uid() or (brand_id is not null and public.owns_brand(brand_id)))
      and payment_status in ('unpaid', 'failed')
      and campaign_status in ('draft', 'pending_payment', 'pending_review')
    )
  );

-- Extend advertisements placements, formats & nullable brand_id for approved advertisers
alter table public.advertisements
  alter column brand_id drop not null,
  add column if not exists target_country text;

alter table public.advertisements drop constraint if exists advertisements_placement_check;
alter table public.advertisements add constraint advertisements_placement_check check (
  placement in (
    'homepage',
    'category',
    'brand',
    'product',
    'search',
    'community',
    'country',
    'business_network'
  )
);

alter table public.advertisements drop constraint if exists advertisements_format_check;
alter table public.advertisements add constraint advertisements_format_check check (
  format in (
    'banner',
    'brand_card',
    'product_card',
    'spotlight',
    'homepage_banner',
    'featured_brand',
    'sponsored_product',
    'category_ad',
    'sponsored_search',
    'community_sponsored_post',
    'country_spotlight',
    'business_network_ad',
    'custom_campaign'
  )
);

drop policy if exists "ads_select_public_own_or_admin" on public.advertisements;
create policy "ads_select_public_own_or_admin"
  on public.advertisements for select
  using (
    (
      approval_status = 'approved'
      and is_sponsored = true
      and is_paused = false
      and exists (
        select 1 from public.campaigns c
        where c.id = campaign_id
          and c.approval_status = 'approved'
          and c.payment_status = 'confirmed'
          and c.campaign_status = 'active'
          and c.spent_cents < c.budget_cents
          and now() between c.start_date and c.end_date
      )
    )
    or (brand_id is not null and public.owns_brand(brand_id))
    or exists (
      select 1 from public.campaigns c
      where c.id = campaign_id and c.advertiser_id = auth.uid()
    )
    or public.is_admin()
  );

drop policy if exists "ads_insert_owner" on public.advertisements;
create policy "ads_insert_owner"
  on public.advertisements for insert
  with check (
    exists (
      select 1 from public.campaigns c
      where c.id = campaign_id
        and (c.advertiser_id = auth.uid() or (c.brand_id is not null and public.owns_brand(c.brand_id)))
    )
    or public.is_admin()
  );

drop policy if exists "ads_update_owner_or_admin" on public.advertisements;
create policy "ads_update_owner_or_admin"
  on public.advertisements for update
  using (
    exists (
      select 1 from public.campaigns c
      where c.id = campaign_id
        and (c.advertiser_id = auth.uid() or (c.brand_id is not null and public.owns_brand(c.brand_id)))
    )
    or public.is_admin()
  );

-- 4. Conversion Events (Aggregated reporting — zero customer PII exposed to advertisers)
create table if not exists public.ad_conversion_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  advertisement_id uuid not null references public.advertisements(id) on delete cascade,
  event_type text not null default 'official_site_visit' check (
    event_type in ('official_site_visit', 'product_interest', 'lead_submit', 'b2b_inquiry')
  ),
  value_cents integer not null default 0 check (value_cents >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  session_fingerprint text not null,
  dedup_bucket timestamptz not null default date_trunc('hour', now()),
  created_at timestamptz not null default now()
);

create unique index if not exists uq_ad_conversion_dedup
  on public.ad_conversion_events(campaign_id, event_type, session_fingerprint, dedup_bucket);
create index if not exists idx_ad_conversion_campaign on public.ad_conversion_events(campaign_id, created_at);

alter table public.ad_conversion_events enable row level security;

drop policy if exists "ad_conversions_select_owner_or_admin" on public.ad_conversion_events;
create policy "ad_conversions_select_owner_or_admin"
  on public.ad_conversion_events for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.campaigns c
      where c.id = campaign_id and c.advertiser_id = auth.uid()
    )
  );

-- 5. Traffic Anomalies (Admin security review only)
create table if not exists public.ad_traffic_anomalies (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.campaigns(id) on delete set null,
  advertisement_id uuid references public.advertisements(id) on delete set null,
  event_type text not null,
  reason text not null,
  session_fingerprint text not null,
  user_agent text,
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high')),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_ad_traffic_anomalies_created on public.ad_traffic_anomalies(created_at desc);

alter table public.ad_traffic_anomalies enable row level security;

drop policy if exists "ad_traffic_anomalies_admin_only" on public.ad_traffic_anomalies;
create policy "ad_traffic_anomalies_admin_only"
  on public.ad_traffic_anomalies for all
  using (public.is_admin())
  with check (public.is_admin());

-- 6. Advertiser Complaints & Disputes
create table if not exists public.ad_complaints (
  id uuid primary key default gen_random_uuid(),
  advertiser_user_id uuid not null references public.profiles(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  category text not null default 'billing' check (
    category in ('billing', 'moderation', 'traffic_quality', 'delivery', 'policy', 'other')
  ),
  subject text not null check (char_length(trim(subject)) >= 3),
  details text not null check (char_length(trim(details)) >= 5),
  status text not null default 'open' check (
    status in ('open', 'investigating', 'resolved', 'dismissed')
  ),
  resolution_notes text,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_ad_complaints_updated_at on public.ad_complaints;
create trigger trg_ad_complaints_updated_at
  before update on public.ad_complaints
  for each row execute function public.set_updated_at();

alter table public.ad_complaints enable row level security;

drop policy if exists "ad_complaints_select_own_or_admin" on public.ad_complaints;
create policy "ad_complaints_select_own_or_admin"
  on public.ad_complaints for select
  using (advertiser_user_id = auth.uid() or public.is_admin());

drop policy if exists "ad_complaints_insert_own" on public.ad_complaints;
create policy "ad_complaints_insert_own"
  on public.ad_complaints for insert
  with check (advertiser_user_id = auth.uid() and status = 'open');

drop policy if exists "ad_complaints_admin_update" on public.ad_complaints;
create policy "ad_complaints_admin_update"
  on public.ad_complaints for update
  using (public.is_admin())
  with check (public.is_admin());

-- 7. Advertising Privacy & Moderation Settings
create table if not exists public.ad_privacy_settings (
  id uuid primary key default gen_random_uuid(),
  retention_days integer not null default 180 check (retention_days >= 30 and retention_days <= 1825),
  require_tracking_consent boolean not null default true,
  sponsored_label_text text not null default 'Sponsored',
  moderation_sla_hours integer not null default 24 check (moderation_sla_hours >= 1),
  prohibited_categories text not null default 'Counterfeits, malware, weapons, deceptive financial offers, unlicensed pharmaceuticals',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.ad_privacy_settings enable row level security;

drop policy if exists "ad_privacy_settings_select_public" on public.ad_privacy_settings;
create policy "ad_privacy_settings_select_public"
  on public.ad_privacy_settings for select
  using (true);

drop policy if exists "ad_privacy_settings_admin_manage" on public.ad_privacy_settings;
create policy "ad_privacy_settings_admin_manage"
  on public.ad_privacy_settings for all
  using (public.is_admin())
  with check (public.is_admin());

insert into public.ad_privacy_settings (retention_days, require_tracking_consent, sponsored_label_text, moderation_sla_hours)
select 180, true, 'Sponsored', 24
where not exists (select 1 from public.ad_privacy_settings);

-- 8. Harden impression/click/conversion RPCs to enforce dates, budget bounds & deduplication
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
declare
  v_camp public.campaigns%rowtype;
  v_cost integer := 0;
begin
  select c.* into v_camp
  from public.campaigns c
  join public.advertisements a on a.campaign_id = c.id
  where a.id = p_advertisement_id
    and c.id = p_campaign_id
    and a.approval_status = 'approved'
    and a.is_paused = false
    and c.approval_status = 'approved'
    and c.payment_status = 'confirmed'
    and c.campaign_status = 'active'
    and c.spent_cents < c.budget_cents
    and now() between c.start_date and c.end_date;

  if not found then
    return false;
  end if;

  insert into public.impressions (
    advertisement_id, campaign_id, placement, user_id, session_fingerprint, dedup_bucket
  )
  values (
    p_advertisement_id, p_campaign_id, p_placement, auth.uid(), p_session_fingerprint, date_trunc('hour', now())
  )
  on conflict do nothing;

  if found and v_camp.pricing_model = 'cpm' then
    v_cost := greatest(1, coalesce(v_camp.unit_price_cents, 800) / 1000);
    update public.campaigns
    set
      spent_cents = least(budget_cents, spent_cents + v_cost),
      campaign_status = case when spent_cents + v_cost >= budget_cents then 'completed' else campaign_status end
    where id = v_camp.id;
  end if;

  return found;
end;
$$;
