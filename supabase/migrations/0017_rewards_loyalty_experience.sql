-- Phase 19: BRANDORA REWARDS, LOYALTY, PRICE ALERTS & RETENTION
-- Integrates cleanly with profiles, brands, products, favourites, collections, notifications, and referrals.

-- 1. Extend collections (public/private visibility + shareable slug) & profiles (preferred_brands)
alter table public.collections
  add column if not exists is_public boolean not null default false,
  add column if not exists share_slug text unique;

create index if not exists idx_collections_public_share on public.collections(share_slug) where is_public = true;

drop policy if exists "collections_public_shared_read" on public.collections;
create policy "collections_public_shared_read"
  on public.collections for select
  using (is_public = true);

drop policy if exists "collection_items_public_shared_read" on public.collection_items;
create policy "collection_items_public_shared_read"
  on public.collection_items for select
  using (
    exists (
      select 1 from public.collections c
      where c.id = collection_items.collection_id and c.is_public = true
    )
  );

alter table public.profiles
  add column if not exists preferred_brands uuid[] not null default '{}';

-- Prevent duplicate brand follows & duplicate product saves for the same user
create unique index if not exists idx_favourites_unique_brand
  on public.favourites(user_id, brand_id) where brand_id is not null;

create unique index if not exists idx_favourites_unique_product
  on public.favourites(user_id, product_id) where product_id is not null;

-- Add deduplication key to notifications
alter table public.notifications
  add column if not exists dedupe_key text;

create unique index if not exists idx_notifications_user_dedupe
  on public.notifications(user_id, dedupe_key) where dedupe_key is not null;

-- 2. Admin-Configurable Loyalty Rules & Campaigns
create table if not exists public.loyalty_rules (
  rule_key text primary key check (
    rule_key in ('profile_completion', 'brand_follow', 'eligible_referral', 'feedback_survey', 'eligible_campaign', 'reward_redemption', 'admin_adjustment')
  ),
  display_name text not null,
  points_value integer not null default 0 check (points_value >= 0),
  expiry_days integer not null default 365 check (expiry_days >= 0),
  max_lifetime_claims integer check (max_lifetime_claims is null or max_lifetime_claims >= 1),
  is_active boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.loyalty_rules enable row level security;

drop policy if exists "loyalty_rules_public_read" on public.loyalty_rules;
create policy "loyalty_rules_public_read"
  on public.loyalty_rules for select
  using (true);

drop policy if exists "loyalty_rules_admin_manage" on public.loyalty_rules;
create policy "loyalty_rules_admin_manage"
  on public.loyalty_rules for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']));

insert into public.loyalty_rules (rule_key, display_name, points_value, expiry_days, max_lifetime_claims, is_active)
values
  ('profile_completion', 'Complete Customer Profile', 20, 365, 1, true),
  ('brand_follow', 'Follow a Verified Brand', 5, 365, 50, true),
  ('eligible_referral', 'Eligible Referral Conversion', 50, 365, 25, true),
  ('feedback_survey', 'Discovery Feedback Survey', 10, 365, 5, true),
  ('eligible_campaign', 'Eligible Campaign Participation', 10, 180, 20, true),
  ('reward_redemption', 'Reward Redemption', 0, 0, null, true),
  ('admin_adjustment', 'Administrator Adjustment', 0, 365, null, true)
on conflict (rule_key) do nothing;

create table if not exists public.loyalty_campaigns (
  id uuid primary key default gen_random_uuid(),
  campaign_key text not null unique check (campaign_key ~ '^[a-z0-9_-]{3,64}$'),
  title text not null,
  description text not null default '',
  points_reward integer not null default 10 check (points_reward >= 1),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null default (now() + interval '90 days'),
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.loyalty_campaigns enable row level security;

drop policy if exists "loyalty_campaigns_read" on public.loyalty_campaigns;
create policy "loyalty_campaigns_read"
  on public.loyalty_campaigns for select
  using (is_active = true or public.is_admin());

drop policy if exists "loyalty_campaigns_admin_manage" on public.loyalty_campaigns;
create policy "loyalty_campaigns_admin_manage"
  on public.loyalty_campaigns for all
  using (public.has_admin_tier(array['super_admin', 'admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin']));

insert into public.loyalty_campaigns (campaign_key, title, description, points_reward, is_active)
select 'global_brand_explorer', 'Global Brand Explorer', 'Participate in discovering international brands across 3+ categories.', 10, true
where not exists (select 1 from public.loyalty_campaigns);

create table if not exists public.loyalty_rewards (
  reward_key text primary key,
  title text not null,
  description text not null default '',
  points_cost integer not null check (points_cost >= 1),
  reward_type text not null default 'platform_perk',
  is_active boolean not null default true
);

alter table public.loyalty_rewards enable row level security;

drop policy if exists "loyalty_rewards_read" on public.loyalty_rewards;
create policy "loyalty_rewards_read"
  on public.loyalty_rewards for select
  using (is_active = true or public.is_admin());

insert into public.loyalty_rewards (reward_key, title, description, points_cost, reward_type, is_active)
values
  ('early_brand_drop_access', 'Early Access to New Brand Drops', 'Priority notification pass for newly verified independent releases.', 50, 'discovery_perk', true),
  ('curated_collection_badge', 'Curator Spotlight Badge', 'Highlight your shared public collections on discovery shelves.', 100, 'community_badge', true)
on conflict (reward_key) do nothing;

-- 3. Customer Loyalty Accounts (Read-Only for Customers; mutated server-side only)
create table if not exists public.customer_loyalty_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  points_balance integer not null default 0 check (points_balance >= 0),
  lifetime_earned integer not null default 0 check (lifetime_earned >= 0),
  lifetime_redeemed integer not null default 0 check (lifetime_redeemed >= 0),
  is_suspended boolean not null default false,
  suspension_reason text,
  updated_at timestamptz not null default now()
);

alter table public.customer_loyalty_accounts enable row level security;

drop policy if exists "loyalty_accounts_own_or_admin_select" on public.customer_loyalty_accounts;
create policy "loyalty_accounts_own_or_admin_select"
  on public.customer_loyalty_accounts for select
  using (auth.uid() = user_id or public.is_admin());

-- 4. Immutable Points Transaction History Ledger
create table if not exists public.loyalty_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  rule_key text not null references public.loyalty_rules(rule_key) on delete restrict,
  points_delta integer not null,
  balance_after integer not null check (balance_after >= 0),
  idempotency_key text not null unique,
  source_entity_id text,
  status text not null default 'posted' check (status in ('posted', 'redeemed', 'expired', 'flagged_fraud')),
  expires_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_loyalty_tx_user_created on public.loyalty_transactions(user_id, created_at desc);

alter table public.loyalty_transactions enable row level security;

drop policy if exists "loyalty_transactions_own_or_admin_select" on public.loyalty_transactions;
create policy "loyalty_transactions_own_or_admin_select"
  on public.loyalty_transactions for select
  using (auth.uid() = user_id or public.is_admin());

-- Prevent direct updates or deletes on loyalty transactions (immutable ledger)
create or replace function public.prevent_loyalty_ledger_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'loyalty_transactions ledger is immutable; post a compensating entry instead.';
end;
$$;

drop trigger if exists trg_loyalty_transactions_immutable on public.loyalty_transactions;
create trigger trg_loyalty_transactions_immutable
  before update or delete on public.loyalty_transactions
  for each row execute function public.prevent_loyalty_ledger_mutation();

-- 5. Feedback Surveys, Price Alerts & Expo Push Tokens
create table if not exists public.feedback_surveys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  helpful_features text not null default '',
  comments text not null default '',
  created_at timestamptz not null default now()
);

alter table public.feedback_surveys enable row level security;

drop policy if exists "feedback_surveys_own_or_admin" on public.feedback_surveys;
create policy "feedback_surveys_own_or_admin"
  on public.feedback_surveys for all
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id);

create table if not exists public.price_alert_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  target_price_cents integer check (target_price_cents is null or target_price_cents >= 0),
  notify_any_drop boolean not null default true,
  notify_availability boolean not null default true,
  last_notified_price_cents integer,
  last_notified_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);

drop trigger if exists trg_price_alerts_updated_at on public.price_alert_subscriptions;
create trigger trg_price_alerts_updated_at
  before update on public.price_alert_subscriptions
  for each row execute function public.set_updated_at();

alter table public.price_alert_subscriptions enable row level security;

drop policy if exists "price_alerts_own_manage" on public.price_alert_subscriptions;
create policy "price_alerts_own_manage"
  on public.price_alert_subscriptions for all
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id);

create table if not exists public.push_device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  expo_push_token text not null unique,
  platform text not null default 'expo' check (platform in ('ios', 'android', 'expo')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.push_device_tokens enable row level security;

drop policy if exists "push_tokens_own_manage" on public.push_device_tokens;
create policy "push_tokens_own_manage"
  on public.push_device_tokens for all
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id);
