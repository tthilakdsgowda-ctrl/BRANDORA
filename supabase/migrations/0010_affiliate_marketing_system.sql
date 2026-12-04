-- ============================================================================
-- BRANDORA Phase 11: Affiliate Marketing & Purchase Tracking System
-- Connects to brands, products, payments, clicks, and audit_logs
-- ============================================================================

-- 1. Affiliate Networks (External partnerships — inactive until approved)
create table if not exists public.affiliate_networks (
  id uuid primary key default gen_random_uuid(),
  network_key text not null unique check (
    network_key in ('amazon_associates', 'cj_affiliate', 'awin', 'impact', 'cuelinks')
  ),
  name text not null check (char_length(trim(name)) >= 2),
  partnership_status text not null default 'pending_approval' check (
    partnership_status in ('pending_approval', 'approved', 'rejected', 'suspended')
  ),
  is_active boolean not null default false,
  tracking_param_name text not null default 'subid',
  publisher_id text,
  attribution_window_days integer not null default 30 check (attribution_window_days between 1 and 365),
  disclosure_required boolean not null default true,
  disclosure_text text not null default 'Affiliate Partner Link: BRANDORA may earn a commission on confirmed qualifying purchases.',
  webhook_secret_env_name text,
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_affiliate_active_requires_approval check (
    not is_active or partnership_status = 'approved'
  )
);

drop trigger if exists trg_affiliate_networks_updated_at on public.affiliate_networks;
create trigger trg_affiliate_networks_updated_at
  before update on public.affiliate_networks
  for each row execute function public.set_updated_at();

alter table public.affiliate_networks enable row level security;

drop policy if exists "affiliate_networks_admin_read" on public.affiliate_networks;
create policy "affiliate_networks_admin_read"
  on public.affiliate_networks for select
  using (public.is_admin() or (is_active = true and partnership_status = 'approved'));

drop policy if exists "affiliate_networks_admin_manage" on public.affiliate_networks;
create policy "affiliate_networks_admin_manage"
  on public.affiliate_networks for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']));

insert into public.affiliate_networks (
  network_key, name, partnership_status, is_active, tracking_param_name, attribution_window_days, disclosure_text, webhook_secret_env_name
)
values
  (
    'amazon_associates',
    'Amazon Associates',
    'pending_approval',
    false,
    'tag',
    1,
    'As an Amazon Associate, BRANDORA earns from qualifying purchases at no additional cost to you.',
    'AFFILIATE_AMAZON_WEBHOOK_SECRET'
  ),
  (
    'cj_affiliate',
    'CJ Affiliate',
    'pending_approval',
    false,
    'sid',
    30,
    'Affiliate Partner Link (CJ Affiliate): BRANDORA may earn a commission on verified purchases.',
    'AFFILIATE_CJ_WEBHOOK_SECRET'
  ),
  (
    'awin',
    'Awin',
    'pending_approval',
    false,
    'clickref',
    30,
    'Affiliate Partner Link (Awin): BRANDORA may earn a commission on confirmed merchant purchases.',
    'AFFILIATE_AWIN_WEBHOOK_SECRET'
  ),
  (
    'impact',
    'Impact',
    'pending_approval',
    false,
    'subId1',
    30,
    'Affiliate Partner Link (Impact): BRANDORA may earn a commission on qualifying conversions.',
    'AFFILIATE_IMPACT_WEBHOOK_SECRET'
  ),
  (
    'cuelinks',
    'Cuelinks',
    'pending_approval',
    false,
    'subid',
    30,
    'Affiliate Partner Link (Cuelinks): BRANDORA may earn a commission on verified Indian & global merchant orders.',
    'AFFILIATE_CUELINKS_WEBHOOK_SECRET'
  )
on conflict (network_key) do nothing;

-- 2. Affiliate Merchants
create table if not exists public.affiliate_merchants (
  id uuid primary key default gen_random_uuid(),
  network_id uuid not null references public.affiliate_networks(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  external_merchant_id text not null,
  name text not null check (char_length(trim(name)) >= 2),
  domain text not null,
  default_commission_rate_bps integer check (default_commission_rate_bps >= 0 and default_commission_rate_bps <= 10000),
  is_approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (network_id, external_merchant_id)
);

drop trigger if exists trg_affiliate_merchants_updated_at on public.affiliate_merchants;
create trigger trg_affiliate_merchants_updated_at
  before update on public.affiliate_merchants
  for each row execute function public.set_updated_at();

alter table public.affiliate_merchants enable row level security;

drop policy if exists "affiliate_merchants_read" on public.affiliate_merchants;
create policy "affiliate_merchants_read"
  on public.affiliate_merchants for select
  using (is_approved = true or public.is_admin());

drop policy if exists "affiliate_merchants_admin_manage" on public.affiliate_merchants;
create policy "affiliate_merchants_admin_manage"
  on public.affiliate_merchants for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin', 'moderator']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin', 'moderator']));

-- 3. Affiliate Products
create table if not exists public.affiliate_products (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  merchant_id uuid not null references public.affiliate_merchants(id) on delete cascade,
  network_id uuid not null references public.affiliate_networks(id) on delete cascade,
  category_name text not null default 'General',
  product_name text not null check (char_length(trim(product_name)) >= 2),
  product_description text not null default '',
  product_image text,
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  affiliate_url text not null check (affiliate_url ~ '^https?://'),
  commission_rate_bps integer check (commission_rate_bps is null or (commission_rate_bps >= 0 and commission_rate_bps <= 10000)),
  commission_note text not null default 'Confirmed network commission rate applies',
  availability text not null default 'in_stock' check (availability in ('in_stock', 'out_of_stock', 'preorder', 'limited')),
  is_approved boolean not null default false,
  is_trending boolean not null default false,
  is_deal boolean not null default false,
  expires_at timestamptz,
  last_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_aff_products_lookup on public.affiliate_products(is_approved, network_id, category_name);
create index if not exists idx_aff_products_product on public.affiliate_products(product_id);

alter table public.affiliate_products enable row level security;

drop policy if exists "affiliate_products_public_approved" on public.affiliate_products;
create policy "affiliate_products_public_approved"
  on public.affiliate_products for select
  using (
    (
      is_approved = true
      and (expires_at is null or expires_at > now())
      and exists (
        select 1 from public.affiliate_networks n
        where n.id = network_id
          and n.is_active = true
          and n.partnership_status = 'approved'
      )
    )
    or public.is_admin()
  );

drop policy if exists "affiliate_products_admin_manage" on public.affiliate_products;
create policy "affiliate_products_admin_manage"
  on public.affiliate_products for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

-- 4. Affiliate Tracking Links
create table if not exists public.affiliate_links (
  id uuid primary key default gen_random_uuid(),
  tracking_code text not null unique,
  affiliate_product_id uuid references public.affiliate_products(id) on delete cascade,
  network_id uuid not null references public.affiliate_networks(id) on delete cascade,
  merchant_id uuid references public.affiliate_merchants(id) on delete set null,
  destination_url text not null check (destination_url ~ '^https?://'),
  campaign_source text not null default 'platform',
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_aff_links_code on public.affiliate_links(tracking_code);

drop trigger if exists trg_affiliate_links_updated_at on public.affiliate_links;
create trigger trg_affiliate_links_updated_at
  before update on public.affiliate_links
  for each row execute function public.set_updated_at();

alter table public.affiliate_links enable row level security;

drop policy if exists "affiliate_links_read" on public.affiliate_links;
create policy "affiliate_links_read"
  on public.affiliate_links for select
  using (is_active = true or public.is_admin());

drop policy if exists "affiliate_links_admin_manage" on public.affiliate_links;
create policy "affiliate_links_admin_manage"
  on public.affiliate_links for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

-- 5. Privacy-Respecting Affiliate Clicks
create table if not exists public.affiliate_clicks (
  id uuid primary key default gen_random_uuid(),
  tracking_code text not null,
  affiliate_link_id uuid references public.affiliate_links(id) on delete set null,
  affiliate_product_id uuid references public.affiliate_products(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  network_id uuid references public.affiliate_networks(id) on delete set null,
  merchant_id uuid references public.affiliate_merchants(id) on delete set null,
  campaign_source text not null default 'platform',
  anonymous_session_id text not null,
  redirect_status text not null default 'redirected' check (
    redirect_status in ('redirected', 'expired', 'invalid_destination', 'inactive_network')
  ),
  clicked_at timestamptz not null default now()
);

create index if not exists idx_aff_clicks_time on public.affiliate_clicks(clicked_at desc);
create index if not exists idx_aff_clicks_code on public.affiliate_clicks(tracking_code);

alter table public.affiliate_clicks enable row level security;

drop policy if exists "affiliate_clicks_admin_read" on public.affiliate_clicks;
create policy "affiliate_clicks_admin_read"
  on public.affiliate_clicks for select
  using (public.is_admin());

-- 6. Affiliate Conversions & Commissions (Strict duplicate transaction protection)
create table if not exists public.affiliate_conversions (
  id uuid primary key default gen_random_uuid(),
  network_id uuid not null references public.affiliate_networks(id) on delete restrict,
  merchant_id uuid references public.affiliate_merchants(id) on delete set null,
  affiliate_product_id uuid references public.affiliate_products(id) on delete set null,
  affiliate_click_id uuid references public.affiliate_clicks(id) on delete set null,
  tracking_code text,
  external_transaction_id text not null,
  order_amount_cents integer not null check (order_amount_cents >= 0),
  commission_amount_cents integer not null check (commission_amount_cents >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  commission_status text not null default 'pending' check (
    commission_status in ('pending', 'approved', 'rejected', 'reversed', 'paid')
  ),
  source_method text not null check (
    source_method in ('webhook', 'postback', 'conversion_api', 'report_import')
  ),
  reversal_reason text,
  reported_at timestamptz not null default now(),
  confirmed_at timestamptz,
  reversed_at timestamptz,
  paid_at timestamptz,
  raw_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (network_id, external_transaction_id)
);

create index if not exists idx_aff_conv_status_time on public.affiliate_conversions(commission_status, reported_at desc);

drop trigger if exists trg_affiliate_conversions_updated_at on public.affiliate_conversions;
create trigger trg_affiliate_conversions_updated_at
  before update on public.affiliate_conversions
  for each row execute function public.set_updated_at();

alter table public.affiliate_conversions enable row level security;

drop policy if exists "affiliate_conversions_admin_read" on public.affiliate_conversions;
create policy "affiliate_conversions_admin_read"
  on public.affiliate_conversions for select
  using (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']));

drop policy if exists "affiliate_conversions_finance_manage" on public.affiliate_conversions;
create policy "affiliate_conversions_finance_manage"
  on public.affiliate_conversions for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']));

-- 7. Integration Health & Error Logs
create table if not exists public.affiliate_integration_logs (
  id uuid primary key default gen_random_uuid(),
  network_id uuid references public.affiliate_networks(id) on delete cascade,
  severity text not null default 'error' check (severity in ('info', 'warning', 'error')),
  event_type text not null,
  message text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.affiliate_integration_logs enable row level security;

drop policy if exists "affiliate_integration_logs_admin" on public.affiliate_integration_logs;
create policy "affiliate_integration_logs_admin"
  on public.affiliate_integration_logs for all
  using (public.is_admin())
  with check (public.is_admin());
