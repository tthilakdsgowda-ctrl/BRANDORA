-- ============================================================================
-- BRANDORA Global Affiliate Commerce Extensions (Phase 23)
-- Extends 0010_affiliate_marketing_system.sql without duplicating merchant,
-- product, brand, analytics, or payment tables.
-- ============================================================================

-- 1. Extend affiliate_networks for Rakuten Advertising, custom networks & explicit capabilities
alter table public.affiliate_networks
  add column if not exists capabilities jsonb not null default '{"webhooks": false, "postback": false, "conversionApi": false, "reportImport": true}'::jsonb;

alter table public.affiliate_networks drop constraint if exists affiliate_networks_network_key_check;
alter table public.affiliate_networks add constraint affiliate_networks_network_key_check check (
  network_key in (
    'amazon_associates',
    'cj_affiliate',
    'awin',
    'impact',
    'rakuten_advertising',
    'cuelinks',
    'custom_partner'
  )
);

insert into public.affiliate_networks (
  network_key, name, partnership_status, is_active, tracking_param_name, attribution_window_days, disclosure_text, webhook_secret_env_name, capabilities
)
values (
  'rakuten_advertising',
  'Rakuten Advertising',
  'pending_approval',
  false,
  'u1',
  30,
  'Affiliate Partner Link (Rakuten Advertising): BRANDORA may earn a commission on confirmed merchant purchases.',
  'AFFILIATE_RAKUTEN_WEBHOOK_SECRET',
  '{"webhooks": true, "postback": true, "conversionApi": true, "reportImport": true}'::jsonb
)
on conflict (network_key) do nothing;

update public.affiliate_networks
set capabilities = case network_key
  when 'amazon_associates' then '{"webhooks": false, "postback": false, "conversionApi": true, "reportImport": true}'::jsonb
  when 'cj_affiliate' then '{"webhooks": false, "postback": false, "conversionApi": true, "reportImport": true}'::jsonb
  when 'awin' then '{"webhooks": true, "postback": true, "conversionApi": true, "reportImport": true}'::jsonb
  when 'impact' then '{"webhooks": true, "postback": true, "conversionApi": true, "reportImport": true}'::jsonb
  else capabilities
end
where network_key in ('amazon_associates', 'cj_affiliate', 'awin', 'impact');

-- 2. Extend affiliate_merchants with full onboarding, currency, commission & integration fields
alter table public.affiliate_merchants
  add column if not exists website_url text,
  add column if not exists country text not null default 'Global',
  add column if not exists affiliate_account_id text,
  add column if not exists supported_currencies text[] not null default array['USD'],
  add column if not exists commission_type text not null default 'percentage',
  add column if not exists fixed_commission_cents integer check (fixed_commission_cents is null or fixed_commission_cents >= 0),
  add column if not exists commission_notes text not null default '',
  add column if not exists integration_status text not null default 'pending';

alter table public.affiliate_merchants drop constraint if exists affiliate_merchants_commission_type_check;
alter table public.affiliate_merchants add constraint affiliate_merchants_commission_type_check
  check (commission_type in ('percentage', 'fixed'));

alter table public.affiliate_merchants drop constraint if exists affiliate_merchants_integration_status_check;
alter table public.affiliate_merchants add constraint affiliate_merchants_integration_status_check
  check (integration_status in ('pending', 'connected', 'paused', 'error'));

-- 3. Extend affiliate_products & affiliate_links for country targeting, campaign IDs & broken-link health checks
alter table public.affiliate_products
  add column if not exists country_code text not null default 'Global',
  add column if not exists target_countries text[] not null default array['Global'];

alter table public.affiliate_links
  add column if not exists country_code text not null default 'Global',
  add column if not exists campaign_id text,
  add column if not exists link_health_status text not null default 'unchecked',
  add column if not exists http_status integer,
  add column if not exists last_checked_at timestamptz,
  add column if not exists last_check_error text;

alter table public.affiliate_links drop constraint if exists affiliate_links_health_check;
alter table public.affiliate_links add constraint affiliate_links_health_check
  check (link_health_status in ('unchecked', 'healthy', 'broken'));

-- 4. Extend affiliate_clicks with brand, campaign, country, bot filtering & duplicate protection
alter table public.affiliate_clicks
  add column if not exists brand_id uuid references public.brands(id) on delete set null,
  add column if not exists campaign_id text,
  add column if not exists country_code text,
  add column if not exists is_valid boolean not null default true,
  add column if not exists is_bot_suspected boolean not null default false,
  add column if not exists is_duplicate boolean not null default false,
  add column if not exists dedup_bucket timestamptz not null default date_trunc('hour', now());

create index if not exists idx_aff_clicks_valid on public.affiliate_clicks(is_valid, clicked_at desc);
create index if not exists idx_aff_clicks_country on public.affiliate_clicks(country_code, clicked_at desc);

-- 5. Extend affiliate_conversions with brand/product attribution, fixed/percentage rules, FX conversion & adjustments/cancellations
alter table public.affiliate_conversions
  add column if not exists brand_id uuid references public.brands(id) on delete set null,
  add column if not exists product_id uuid references public.products(id) on delete set null,
  add column if not exists country_code text,
  add column if not exists commission_type text not null default 'percentage',
  add column if not exists commission_rate_bps integer,
  add column if not exists fx_rate_to_usd numeric(12,6) not null default 1.0,
  add column if not exists usd_equivalent_cents integer,
  add column if not exists adjustment_delta_cents integer not null default 0,
  add column if not exists adjustment_reason text;

alter table public.affiliate_conversions drop constraint if exists affiliate_conversions_commission_status_check;
alter table public.affiliate_conversions add constraint affiliate_conversions_commission_status_check check (
  commission_status in ('pending', 'approved', 'rejected', 'cancelled', 'reversed', 'adjusted', 'paid')
);

alter table public.affiliate_conversions drop constraint if exists affiliate_conversions_commission_type_check;
alter table public.affiliate_conversions add constraint affiliate_conversions_commission_type_check check (
  commission_type in ('percentage', 'fixed')
);

-- 6. Affiliate Privacy, Tracking Consent & Retention Settings
create table if not exists public.affiliate_privacy_settings (
  id uuid primary key default gen_random_uuid(),
  retention_days integer not null default 180 check (retention_days >= 30 and retention_days <= 1825),
  require_tracking_consent boolean not null default false,
  opt_out_cookie_name text not null default 'brandora_aff_optout',
  disclosure_banner_text text not null default 'BRANDORA is a discovery platform. Purchases complete on external merchant websites, and BRANDORA may earn affiliate commissions from qualifying orders.',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.affiliate_privacy_settings enable row level security;

drop policy if exists "affiliate_privacy_settings_select_public" on public.affiliate_privacy_settings;
create policy "affiliate_privacy_settings_select_public"
  on public.affiliate_privacy_settings for select
  using (true);

drop policy if exists "affiliate_privacy_settings_admin_manage" on public.affiliate_privacy_settings;
create policy "affiliate_privacy_settings_admin_manage"
  on public.affiliate_privacy_settings for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']));

insert into public.affiliate_privacy_settings (retention_days, require_tracking_consent)
select 180, false
where not exists (select 1 from public.affiliate_privacy_settings);
