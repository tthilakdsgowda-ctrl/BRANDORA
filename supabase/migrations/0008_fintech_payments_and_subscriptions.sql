-- ============================================================================
-- BRANDORA Phase 9: Centralized Fintech, Subscriptions, Invoices, Webhooks & Tax
-- Connects directly to subscriptions, payments, campaigns, and audit_logs
-- ============================================================================

-- 1. Admin-configurable Subscription Plans (FREE $0, PRO $50, BUSINESS $100)
create table if not exists public.subscription_plans (
  plan_key text primary key check (plan_key in ('free', 'pro', 'business')),
  name text not null check (char_length(trim(name)) >= 2),
  description text not null default '',
  monthly_price_cents integer not null check (monthly_price_cents >= 0),
  annual_price_cents integer not null check (annual_price_cents >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  product_limit integer not null check (product_limit > 0),
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_subscription_plans_updated_at on public.subscription_plans;
create trigger trg_subscription_plans_updated_at
  before update on public.subscription_plans
  for each row execute function public.set_updated_at();

alter table public.subscription_plans enable row level security;

drop policy if exists "subscription_plans_select_public" on public.subscription_plans;
create policy "subscription_plans_select_public"
  on public.subscription_plans for select
  using (is_active = true or public.is_admin());

drop policy if exists "subscription_plans_admin_manage" on public.subscription_plans;
create policy "subscription_plans_admin_manage"
  on public.subscription_plans for all
  using (public.is_admin())
  with check (public.is_admin());

insert into public.subscription_plans (
  plan_key, name, description, monthly_price_cents, annual_price_cents, currency, product_limit, features, is_active, sort_order
)
values
  (
    'free',
    'Free',
    'Essential global presence for emerging and independent brands.',
    0,
    0,
    'USD',
    10,
    '["Public official brand profile","Up to 10 product listings","Basic real-time analytics totals","Standard organic discovery indexing"]'::jsonb,
    true,
    1
  ),
  (
    'pro',
    'Pro',
    'Advanced analytics, expanded catalog quota, and ad readiness.',
    5000,
    48000,
    'USD',
    250,
    '["Up to 250 product listings","Daily analytics timeline & CSV export","Priority review eligibility","Advertising campaign access"]'::jsonb,
    true,
    2
  ),
  (
    'business',
    'Business',
    'Scale catalog capacity and enterprise support for global brands.',
    10000,
    96000,
    'USD',
    1000,
    '["Up to 1,000 product listings","Full telemetry & CSV reporting","Dedicated billing & tax invoices","Multi-placement advertising support"]'::jsonb,
    true,
    3
  )
on conflict (plan_key) do nothing;

-- 2. Configurable Tax & Business Billing Settings
create table if not exists public.tax_settings (
  id uuid primary key default gen_random_uuid(),
  business_name text not null default 'BRANDORA Global Inc.',
  business_address text not null default 'Global Brand Discovery Platform',
  tax_id_label text not null default 'Tax / GST / VAT ID',
  tax_id_value text not null default '',
  tax_name text not null default 'Tax',
  default_tax_rate_bps integer not null default 0 check (default_tax_rate_bps >= 0 and default_tax_rate_bps <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_tax_settings_updated_at on public.tax_settings;
create trigger trg_tax_settings_updated_at
  before update on public.tax_settings
  for each row execute function public.set_updated_at();

alter table public.tax_settings enable row level security;

drop policy if exists "tax_settings_select_public" on public.tax_settings;
create policy "tax_settings_select_public"
  on public.tax_settings for select
  using (true);

drop policy if exists "tax_settings_admin_manage" on public.tax_settings;
create policy "tax_settings_admin_manage"
  on public.tax_settings for all
  using (public.is_admin())
  with check (public.is_admin());

insert into public.tax_settings (business_name, business_address, tax_name, default_tax_rate_bps)
select 'BRANDORA Global Inc.', 'Global Brand Discovery Platform', 'Tax', 0
where not exists (select 1 from public.tax_settings);

-- 3. Extend subscriptions for Business plan + 6 lifecycle statuses
alter table public.subscriptions
  add column if not exists provider text not null default 'free',
  add column if not exists cancel_at_period_end boolean not null default false,
  add column if not exists cancelled_at timestamptz,
  add column if not exists pending_plan text,
  add column if not exists last_payment_id uuid references public.payments(id) on delete set null;

alter table public.subscriptions drop constraint if exists subscriptions_plan_check;
alter table public.subscriptions add constraint subscriptions_plan_check
  check (plan in ('free', 'pro', 'business', 'premium', 'featured'));

alter table public.subscriptions drop constraint if exists subscriptions_status_check;
alter table public.subscriptions add constraint subscriptions_status_check
  check (status in ('pending', 'active', 'past_due', 'cancelled', 'expired', 'suspended', 'trialing'));

-- Guard subscriptions so ordinary users cannot bypass billing via direct client updates
drop policy if exists "subscriptions_owner_safe_update" on public.subscriptions;
drop policy if exists "subscriptions_admin_manage" on public.subscriptions;
create policy "subscriptions_admin_manage"
  on public.subscriptions for all
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Extend payments ledger with Razorpay/Stripe, tax breakdown, affiliate type, idempotency
alter table public.payments
  add column if not exists idempotency_key text unique,
  add column if not exists subtotal_cents integer,
  add column if not exists tax_cents integer not null default 0 check (tax_cents >= 0),
  add column if not exists tax_rate_bps integer not null default 0 check (tax_rate_bps >= 0),
  add column if not exists billing_cycle text,
  add column if not exists target_plan text;

alter table public.payments drop constraint if exists payments_provider_check;
alter table public.payments add constraint payments_provider_check
  check (provider in ('stripe', 'razorpay', 'manual_admin'));

alter table public.payments drop constraint if exists payments_payment_type_check;
alter table public.payments add constraint payments_payment_type_check
  check (payment_type in ('subscription', 'advertising', 'affiliate'));

-- Immutable transaction guard: ordinary authenticated users can NEVER insert/update/delete payments
create or replace function public.prevent_non_admin_payment_mutation()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    raise exception 'Transaction records are immutable and cannot be modified by ordinary users.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_payments_immutable on public.payments;
create trigger trg_payments_immutable
  before insert or update or delete on public.payments
  for each row execute function public.prevent_non_admin_payment_mutation();

-- 5. Idempotent Webhook Events Ledger
create table if not exists public.webhook_events (
  event_id text primary key,
  provider text not null check (provider in ('stripe', 'razorpay')),
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

alter table public.webhook_events enable row level security;

drop policy if exists "webhook_events_admin_only" on public.webhook_events;
create policy "webhook_events_admin_only"
  on public.webhook_events for all
  using (public.is_admin())
  with check (public.is_admin());
