-- ============================================================================
-- BRANDORA Phase 25: Enterprise Brand Portal, Developer API & Global Integrations
-- Connects to profiles, brands, products, categories, pim_import_jobs,
-- payments, subscriptions, audit_logs, and notifications.
-- ============================================================================

-- 1. Configurable Enterprise Plan Tiers
create table if not exists public.enterprise_plan_configs (
  plan_key text primary key check (plan_key in ('starter', 'business', 'enterprise')),
  display_name text not null,
  monthly_api_requests_limit integer not null default 50000 check (monthly_api_requests_limit >= 1000),
  rate_limit_per_minute integer not null default 60 check (rate_limit_per_minute >= 10),
  team_member_limit integer not null default 5 check (team_member_limit >= 1),
  brand_limit integer not null default 3 check (brand_limit >= 1),
  product_limit integer not null default 500 check (product_limit >= 10),
  webhooks_enabled boolean not null default true,
  analytics_enabled boolean not null default true,
  integrations_enabled boolean not null default false,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.enterprise_plan_configs enable row level security;

drop policy if exists "enterprise_plan_configs_read" on public.enterprise_plan_configs;
create policy "enterprise_plan_configs_read"
  on public.enterprise_plan_configs for select
  using (is_active = true or public.is_admin());

drop policy if exists "enterprise_plan_configs_admin" on public.enterprise_plan_configs;
create policy "enterprise_plan_configs_admin"
  on public.enterprise_plan_configs for all
  using (public.is_admin())
  with check (public.is_admin());

insert into public.enterprise_plan_configs (
  plan_key, display_name, monthly_api_requests_limit, rate_limit_per_minute,
  team_member_limit, brand_limit, product_limit, webhooks_enabled, analytics_enabled, integrations_enabled
)
values
  ('starter', 'Starter', 25000, 60, 5, 2, 250, true, true, false),
  ('business', 'Business', 250000, 180, 20, 10, 5000, true, true, true),
  ('enterprise', 'Enterprise', 2000000, 600, 100, 50, 50000, true, true, true)
on conflict (plan_key) do nothing;

-- 2. Enterprise Accounts
create table if not exists public.enterprise_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.profiles(id) on delete cascade,
  company_name text not null check (char_length(trim(company_name)) >= 2),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  website_url text not null check (website_url ~ '^https?://'),
  country text not null default 'Global',
  contact_email text not null,
  plan_key text not null default 'starter' references public.enterprise_plan_configs(plan_key),
  approval_status text not null default 'pending' check (
    approval_status in ('pending', 'under_review', 'approved', 'rejected', 'suspended')
  ),
  subscription_status text not null default 'trialing' check (
    subscription_status in ('trialing', 'active', 'past_due', 'cancelled')
  ),
  last_payment_id uuid references public.payments(id) on delete set null,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_enterprise_accounts_owner on public.enterprise_accounts(owner_user_id);

drop trigger if exists trg_enterprise_accounts_updated_at on public.enterprise_accounts;
create trigger trg_enterprise_accounts_updated_at
  before update on public.enterprise_accounts
  for each row execute function public.set_updated_at();

-- 3. Enterprise Brand Links (Multi-brand portfolio without duplicating brands table)
create table if not exists public.enterprise_brands (
  enterprise_id uuid not null references public.enterprise_accounts(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (enterprise_id, brand_id)
);

-- 4. Enterprise Team Members & Invitations (6 RBAC Roles)
create table if not exists public.enterprise_members (
  id uuid primary key default gen_random_uuid(),
  enterprise_id uuid not null references public.enterprise_accounts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (
    role in ('owner', 'administrator', 'manager', 'marketing_manager', 'analyst', 'developer')
  ),
  status text not null default 'active' check (status in ('active', 'suspended')),
  joined_at timestamptz not null default now(),
  unique (enterprise_id, user_id)
);

create table if not exists public.enterprise_invitations (
  id uuid primary key default gen_random_uuid(),
  enterprise_id uuid not null references public.enterprise_accounts(id) on delete cascade,
  email text not null,
  role text not null check (
    role in ('owner', 'administrator', 'manager', 'marketing_manager', 'analyst', 'developer')
  ),
  invite_token text not null unique,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create or replace function public.is_enterprise_member(p_enterprise_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.enterprise_accounts ea
    where ea.id = p_enterprise_id and ea.owner_user_id = auth.uid()
  )
  or exists (
    select 1 from public.enterprise_members em
    where em.enterprise_id = p_enterprise_id
      and em.user_id = auth.uid()
      and em.status = 'active'
  );
$$;

alter table public.enterprise_accounts enable row level security;
drop policy if exists "enterprise_accounts_member_or_admin" on public.enterprise_accounts;
create policy "enterprise_accounts_member_or_admin"
  on public.enterprise_accounts for select
  using (public.is_enterprise_member(id) or public.is_admin());

drop policy if exists "enterprise_accounts_insert_self" on public.enterprise_accounts;
create policy "enterprise_accounts_insert_self"
  on public.enterprise_accounts for insert
  with check (owner_user_id = auth.uid() and approval_status = 'pending');

drop policy if exists "enterprise_accounts_admin_or_owner_update" on public.enterprise_accounts;
create policy "enterprise_accounts_admin_or_owner_update"
  on public.enterprise_accounts for update
  using (owner_user_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      owner_user_id = auth.uid()
      and approval_status = (select ea.approval_status from public.enterprise_accounts ea where ea.id = id)
    )
  );

alter table public.enterprise_brands enable row level security;
drop policy if exists "enterprise_brands_member_or_admin" on public.enterprise_brands;
create policy "enterprise_brands_member_or_admin"
  on public.enterprise_brands for all
  using (public.is_enterprise_member(enterprise_id) or public.is_admin())
  with check (public.is_enterprise_member(enterprise_id) or public.is_admin());

alter table public.enterprise_members enable row level security;
drop policy if exists "enterprise_members_read" on public.enterprise_members;
create policy "enterprise_members_read"
  on public.enterprise_members for select
  using (public.is_enterprise_member(enterprise_id) or public.is_admin());

drop policy if exists "enterprise_members_manage" on public.enterprise_members;
create policy "enterprise_members_manage"
  on public.enterprise_members for all
  using (public.is_admin() or exists (
    select 1 from public.enterprise_members em
    where em.enterprise_id = enterprise_members.enterprise_id
      and em.user_id = auth.uid()
      and em.role in ('owner', 'administrator')
      and em.status = 'active'
  ))
  with check (public.is_admin() or exists (
    select 1 from public.enterprise_members em
    where em.enterprise_id = enterprise_members.enterprise_id
      and em.user_id = auth.uid()
      and em.role in ('owner', 'administrator')
      and em.status = 'active'
  ));

alter table public.enterprise_invitations enable row level security;
drop policy if exists "enterprise_invitations_access" on public.enterprise_invitations;
create policy "enterprise_invitations_access"
  on public.enterprise_invitations for all
  using (public.is_enterprise_member(enterprise_id) or public.is_admin())
  with check (public.is_enterprise_member(enterprise_id) or public.is_admin());

-- 5. API Keys (Hashed SHA-256 credentials only; never store plaintext keys)
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  enterprise_id uuid not null references public.enterprise_accounts(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  key_prefix text not null,
  key_hash text not null unique,
  permissions text[] not null default array['read:brands', 'read:products', 'read:categories', 'read:search'],
  rate_limit_per_minute integer not null default 60 check (rate_limit_per_minute >= 1),
  monthly_quota integer not null default 25000 check (monthly_quota >= 100),
  monthly_usage integer not null default 0 check (monthly_usage >= 0),
  usage_month text not null default to_char(now(), 'YYYY-MM'),
  is_revoked boolean not null default false,
  revoked_at timestamptz,
  last_used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_api_keys_hash on public.api_keys(key_hash);
create index if not exists idx_api_keys_enterprise on public.api_keys(enterprise_id);

alter table public.api_keys enable row level security;
drop policy if exists "api_keys_member_or_admin" on public.api_keys;
create policy "api_keys_member_or_admin"
  on public.api_keys for all
  using (public.is_enterprise_member(enterprise_id) or public.is_admin())
  with check (public.is_enterprise_member(enterprise_id) or public.is_admin());

-- 6. API Request Logs (Tenant-isolated API telemetry)
create table if not exists public.api_request_logs (
  id uuid primary key default gen_random_uuid(),
  api_key_id uuid references public.api_keys(id) on delete set null,
  enterprise_id uuid not null references public.enterprise_accounts(id) on delete cascade,
  endpoint text not null,
  method text not null,
  status_code integer not null,
  response_time_ms integer not null default 0 check (response_time_ms >= 0),
  rate_limited boolean not null default false,
  error_code text,
  created_at timestamptz not null default now()
);

create index if not exists idx_api_request_logs_enterprise_time on public.api_request_logs(enterprise_id, created_at desc);

alter table public.api_request_logs enable row level security;
drop policy if exists "api_request_logs_member_or_admin" on public.api_request_logs;
create policy "api_request_logs_member_or_admin"
  on public.api_request_logs for select
  using (public.is_enterprise_member(enterprise_id) or public.is_admin());

-- 7. Enterprise Webhooks & Delivery History
create table if not exists public.enterprise_webhooks (
  id uuid primary key default gen_random_uuid(),
  enterprise_id uuid not null references public.enterprise_accounts(id) on delete cascade,
  target_url text not null check (target_url ~ '^https://'),
  event_types text[] not null default array['product.created', 'product.updated', 'catalogue.sync.completed'],
  signing_secret text not null,
  is_active boolean not null default true,
  failure_count integer not null default 0 check (failure_count >= 0),
  last_delivered_at timestamptz,
  last_error text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.enterprise_webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  webhook_id uuid not null references public.enterprise_webhooks(id) on delete cascade,
  enterprise_id uuid not null references public.enterprise_accounts(id) on delete cascade,
  event_type text not null,
  idempotency_key text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'delivered', 'retrying', 'failed')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  http_status integer,
  response_excerpt text,
  next_retry_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  unique (webhook_id, idempotency_key)
);

create index if not exists idx_webhook_deliveries_enterprise on public.enterprise_webhook_deliveries(enterprise_id, created_at desc);

alter table public.enterprise_webhooks enable row level security;
drop policy if exists "enterprise_webhooks_member_or_admin" on public.enterprise_webhooks;
create policy "enterprise_webhooks_member_or_admin"
  on public.enterprise_webhooks for all
  using (public.is_enterprise_member(enterprise_id) or public.is_admin())
  with check (public.is_enterprise_member(enterprise_id) or public.is_admin());

alter table public.enterprise_webhook_deliveries enable row level security;
drop policy if exists "enterprise_webhook_deliveries_member_or_admin" on public.enterprise_webhook_deliveries;
create policy "enterprise_webhook_deliveries_member_or_admin"
  on public.enterprise_webhook_deliveries for select
  using (public.is_enterprise_member(enterprise_id) or public.is_admin());

-- 8. Authorized Ecommerce Platform Integrations (Zero raw passwords stored)
create table if not exists public.ecommerce_integrations (
  id uuid primary key default gen_random_uuid(),
  enterprise_id uuid not null references public.enterprise_accounts(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  platform text not null check (platform in ('shopify', 'woocommerce', 'adobe_commerce', 'bigcommerce', 'custom')),
  store_domain text not null,
  oauth_mode text not null default 'oauth2' check (oauth_mode in ('oauth2', 'api_token', 'webhook_feed')),
  token_digest text,
  scopes text[] not null default array['read_products'],
  sync_schedule text not null default 'manual' check (sync_schedule in ('manual', 'hourly', 'daily')),
  status text not null default 'pending_authorization' check (
    status in ('pending_authorization', 'connected', 'sync_error', 'paused', 'disconnected')
  ),
  last_synced_at timestamptz,
  last_error text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_ecommerce_integrations_updated_at on public.ecommerce_integrations;
create trigger trg_ecommerce_integrations_updated_at
  before update on public.ecommerce_integrations
  for each row execute function public.set_updated_at();

alter table public.ecommerce_integrations enable row level security;
drop policy if exists "ecommerce_integrations_member_or_admin" on public.ecommerce_integrations;
create policy "ecommerce_integrations_member_or_admin"
  on public.ecommerce_integrations for all
  using (public.is_enterprise_member(enterprise_id) or public.is_admin())
  with check (public.is_enterprise_member(enterprise_id) or public.is_admin());
