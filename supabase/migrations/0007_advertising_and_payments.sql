-- ============================================================================
-- BRANDORA Phase 8: Advertising, Configurable Pricing, Payments & Refunds
-- Extends existing campaigns, advertisements, payments, clicks, and impressions
-- ============================================================================

-- 1. Admin-configurable advertising pricing & placements table
create table if not exists public.ad_pricing_configs (
  id uuid primary key default gen_random_uuid(),
  format_key text not null unique check (
    format_key in (
      'homepage_banner',
      'featured_brand',
      'sponsored_product',
      'category_ad',
      'sponsored_search',
      'custom_campaign'
    )
  ),
  label text not null check (char_length(trim(label)) >= 2),
  description text not null default '',
  placement text not null check (placement in ('homepage', 'category', 'brand', 'product', 'search')),
  base_price_cents integer not null check (base_price_cents > 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  billing_unit text not null default 'month' check (billing_unit in ('month', 'campaign')),
  is_custom boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_ad_pricing_configs_updated_at on public.ad_pricing_configs;
create trigger trg_ad_pricing_configs_updated_at
  before update on public.ad_pricing_configs
  for each row execute function public.set_updated_at();

alter table public.ad_pricing_configs enable row level security;

drop policy if exists "ad_pricing_select_public" on public.ad_pricing_configs;
create policy "ad_pricing_select_public"
  on public.ad_pricing_configs for select
  using (is_active = true or public.is_admin());

drop policy if exists "ad_pricing_admin_manage" on public.ad_pricing_configs;
create policy "ad_pricing_admin_manage"
  on public.ad_pricing_configs for all
  using (public.is_admin())
  with check (public.is_admin());

-- Seed initial configurable pricing
insert into public.ad_pricing_configs (
  format_key, label, description, placement, base_price_cents, currency, billing_unit, is_custom, is_active, sort_order
)
values
  ('homepage_banner', 'Homepage Banner Advertisement', 'High-visibility top-of-page hero banner across global discovery.', 'homepage', 15000, 'USD', 'month', false, true, 1),
  ('featured_brand', 'Featured Brand Placement', 'Prominent sponsored spotlight in homepage & directory brand showcases.', 'brand', 10000, 'USD', 'month', false, true, 2),
  ('sponsored_product', 'Sponsored Product Placement', 'Elevated sponsored product card on product discovery feeds.', 'product', 3000, 'USD', 'month', false, true, 3),
  ('category_ad', 'Category Advertisement', 'Targeted placement inside sector and category exploration pages.', 'category', 7500, 'USD', 'month', false, true, 4),
  ('sponsored_search', 'Sponsored Search Placement', 'Distinctly labeled SPONSORED card alongside discovery search results.', 'search', 7500, 'USD', 'month', false, true, 5),
  ('custom_campaign', 'Custom Advertising Campaign', 'Bespoke multi-placement promotion starting at $250.', 'homepage', 25000, 'USD', 'campaign', true, true, 6)
on conflict (format_key) do nothing;

-- 2. Extend campaigns table with 9-state lifecycle, payment status & policy acceptance
alter table public.campaigns
  add column if not exists format_key text not null default 'featured_brand',
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists currency text not null default 'USD',
  add column if not exists rejection_reason text,
  add column if not exists policy_accepted boolean not null default false,
  add column if not exists renewed_from_campaign_id uuid references public.campaigns(id) on delete set null;

alter table public.campaigns drop constraint if exists campaigns_budget_cents_check;
alter table public.campaigns add constraint campaigns_budget_cents_check check (budget_cents >= 3000);

alter table public.campaigns drop constraint if exists campaigns_campaign_status_check;
alter table public.campaigns add constraint campaigns_campaign_status_check check (
  campaign_status in (
    'draft',
    'pending_payment',
    'payment_confirmed',
    'under_review',
    'approved',
    'active',
    'paused',
    'rejected',
    'completed',
    'cancelled'
  )
);

alter table public.campaigns drop constraint if exists campaigns_approval_status_check;
alter table public.campaigns add constraint campaigns_approval_status_check check (
  approval_status in ('pending', 'under_review', 'approved', 'rejected')
);

alter table public.campaigns drop constraint if exists campaigns_payment_status_check;
alter table public.campaigns add constraint campaigns_payment_status_check check (
  payment_status in ('unpaid', 'pending', 'confirmed', 'failed', 'refunded')
);

alter table public.campaigns drop constraint if exists campaigns_currency_check;
alter table public.campaigns add constraint campaigns_currency_check check (char_length(currency) = 3);

-- Strict server-enforced trigger: ONLY approved + payment_confirmed campaigns can become active
create or replace function public.enforce_campaign_activation_guard()
returns trigger
language plpgsql
as $$
begin
  if new.campaign_status = 'active' and (new.approval_status <> 'approved' or new.payment_status <> 'confirmed') then
    raise exception 'Campaign cannot become active until both payment is confirmed and admin approval is granted.';
  end if;

  if new.payment_status <> 'confirmed' and new.campaign_status = 'active' then
    new.campaign_status := 'pending_payment';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_campaign_activation_guard on public.campaigns;
create trigger trg_enforce_campaign_activation_guard
  before insert or update on public.campaigns
  for each row execute function public.enforce_campaign_activation_guard();

-- Update campaigns RLS so owners can create/edit draft/pending/paused campaigns without self-approving or self-confirming payment
drop policy if exists "campaigns_insert_owner" on public.campaigns;
create policy "campaigns_insert_owner"
  on public.campaigns for insert
  with check (
    auth.uid() = advertiser_id
    and public.owns_brand(brand_id)
    and approval_status = 'pending'
    and payment_status = 'unpaid'
    and campaign_status in ('draft', 'pending_payment')
  );

drop policy if exists "campaigns_update_owner_or_admin" on public.campaigns;
create policy "campaigns_update_owner_or_admin"
  on public.campaigns for update
  using (advertiser_id = auth.uid() or public.owns_brand(brand_id) or public.is_admin())
  with check (
    public.is_admin()
    or (
      (advertiser_id = auth.uid() or public.owns_brand(brand_id))
      and payment_status = (select c.payment_status from public.campaigns c where c.id = id)
      and approval_status in ('pending', 'approved')
      and (
        campaign_status in ('draft', 'pending_payment', 'paused')
        or (
          campaign_status = 'active'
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
      (advertiser_id = auth.uid() or public.owns_brand(brand_id))
      and payment_status in ('unpaid', 'failed')
      and campaign_status in ('draft', 'pending_payment')
    )
  );

-- 3. Extend advertisements table & strict public display RLS
alter table public.advertisements
  add column if not exists description text not null default '',
  add column if not exists cta_label text not null default 'Visit Official Site',
  add column if not exists is_paused boolean not null default false;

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
    'custom_campaign'
  )
);

alter table public.advertisements drop constraint if exists advertisements_approval_status_check;
alter table public.advertisements add constraint advertisements_approval_status_check check (
  approval_status in ('pending', 'under_review', 'approved', 'rejected')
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
          and now() between c.start_date and c.end_date
      )
    )
    or public.owns_brand(brand_id)
    or public.is_admin()
  );

-- 4. Extend payments table for Stripe checkout sessions, invoices, and refunds
alter table public.payments
  add column if not exists provider text not null default 'stripe',
  add column if not exists provider_checkout_id text unique,
  add column if not exists provider_payment_intent_id text,
  add column if not exists invoice_number text unique,
  add column if not exists refunded_amount_cents integer not null default 0 check (refunded_amount_cents >= 0),
  add column if not exists refund_reason text,
  add column if not exists paid_at timestamptz,
  add column if not exists refunded_at timestamptz,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create index if not exists idx_payments_campaign on public.payments(campaign_id);
create index if not exists idx_payments_checkout on public.payments(provider_checkout_id);

-- 5. Harden impression & click RPCs so inactive/unpaid ads are never counted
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
  if not exists (
    select 1
    from public.advertisements a
    join public.campaigns c on c.id = a.campaign_id
    where a.id = p_advertisement_id
      and c.id = p_campaign_id
      and a.approval_status = 'approved'
      and a.is_paused = false
      and c.approval_status = 'approved'
      and c.payment_status = 'confirmed'
      and c.campaign_status = 'active'
  ) then
    return false;
  end if;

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
