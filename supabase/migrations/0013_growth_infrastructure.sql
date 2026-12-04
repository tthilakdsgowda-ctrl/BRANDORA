-- Phase 15: BRANDORA Growth, Referrals, Partnerships, Experiments & Email Infrastructure
-- Connects cleanly to profiles, brands, discovery_events, curated_content, newsletter_subscribers, and admin_audit_logs.

-- 1. Referral Program Configuration & Tracking
create table if not exists public.referral_configs (
  id uuid primary key default gen_random_uuid(),
  program_name text not null default 'BRANDORA Global Referral Program',
  referrer_reward_cents integer not null default 1000 check (referrer_reward_cents >= 0),
  referee_reward_cents integer not null default 500 check (referee_reward_cents >= 0),
  currency text not null default 'USD' check (currency in ('USD', 'INR', 'GBP', 'EUR', 'JPY')),
  min_account_age_hours integer not null default 24 check (min_account_age_hours >= 0),
  max_rewards_per_user integer not null default 25 check (max_rewards_per_user >= 1),
  require_verified_referee boolean not null default true,
  is_active boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_referral_configs_updated_at on public.referral_configs;
create trigger trg_referral_configs_updated_at
  before update on public.referral_configs
  for each row execute function public.set_updated_at();

alter table public.referral_configs enable row level security;

drop policy if exists "referral_configs_public_read" on public.referral_configs;
create policy "referral_configs_public_read"
  on public.referral_configs for select
  using (true);

drop policy if exists "referral_configs_admin_manage" on public.referral_configs;
create policy "referral_configs_admin_manage"
  on public.referral_configs for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']));

insert into public.referral_configs (program_name, referrer_reward_cents, referee_reward_cents, currency, min_account_age_hours, max_rewards_per_user, require_verified_referee, is_active)
select 'BRANDORA Global Referral Program', 1000, 500, 'USD', 24, 25, true, true
where not exists (select 1 from public.referral_configs);

create table if not exists public.referral_codes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  code text not null unique check (char_length(trim(code)) >= 6),
  clicks_count integer not null default 0 check (clicks_count >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_referral_codes_code on public.referral_codes(code);

alter table public.referral_codes enable row level security;

drop policy if exists "referral_codes_owner_or_admin" on public.referral_codes;
create policy "referral_codes_owner_or_admin"
  on public.referral_codes for select
  using (auth.uid() = owner_id or public.is_admin());

drop policy if exists "referral_codes_owner_insert" on public.referral_codes;
create policy "referral_codes_owner_insert"
  on public.referral_codes for insert
  with check (auth.uid() = owner_id);

create table if not exists public.referral_events (
  id uuid primary key default gen_random_uuid(),
  referral_code_id uuid not null references public.referral_codes(id) on delete cascade,
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  referred_user_id uuid not null unique references public.profiles(id) on delete cascade,
  device_fingerprint text not null default '',
  conversion_type text not null default 'registration' check (
    conversion_type in ('registration', 'brand_verified', 'subscription_paid', 'first_purchase')
  ),
  reward_cents integer not null default 0 check (reward_cents >= 0),
  status text not null default 'pending' check (
    status in ('pending', 'qualified', 'rewarded', 'rejected_fraud')
  ),
  rejection_reason text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (referrer_id <> referred_user_id)
);

create index if not exists idx_referral_events_referrer on public.referral_events(referrer_id, status);
create index if not exists idx_referral_events_fp on public.referral_events(device_fingerprint, created_at desc);

drop trigger if exists trg_referral_events_updated_at on public.referral_events;
create trigger trg_referral_events_updated_at
  before update on public.referral_events
  for each row execute function public.set_updated_at();

alter table public.referral_events enable row level security;

drop policy if exists "referral_events_participant_or_admin" on public.referral_events;
create policy "referral_events_participant_or_admin"
  on public.referral_events for select
  using (auth.uid() = referrer_id or auth.uid() = referred_user_id or public.is_admin());

drop policy if exists "referral_events_admin_manage" on public.referral_events;
create policy "referral_events_admin_manage"
  on public.referral_events for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'moderator', 'finance_admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'moderator', 'finance_admin']));

-- 2. Partnership Applications
create table if not exists public.partnership_applications (
  id uuid primary key default gen_random_uuid(),
  business_name text not null check (char_length(trim(business_name)) >= 2),
  website text not null,
  contact_person text not null check (char_length(trim(contact_person)) >= 2),
  business_email text not null check (business_email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  country text not null check (char_length(trim(country)) >= 2),
  partnership_type text not null check (
    partnership_type in ('brand_onboarding', 'affiliate_merchant', 'distribution_media', 'regional_expansion', 'strategic_sponsor')
  ),
  proposal text not null check (char_length(trim(proposal)) >= 20),
  status text not null default 'submitted' check (
    status in ('submitted', 'under_review', 'approved', 'declined')
  ),
  admin_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_partnership_applications_status on public.partnership_applications(status, created_at desc);

drop trigger if exists trg_partnership_applications_updated_at on public.partnership_applications;
create trigger trg_partnership_applications_updated_at
  before update on public.partnership_applications
  for each row execute function public.set_updated_at();

alter table public.partnership_applications enable row level security;

drop policy if exists "partnership_applications_public_insert" on public.partnership_applications;
create policy "partnership_applications_public_insert"
  on public.partnership_applications for insert
  with check (status = 'submitted');

drop policy if exists "partnership_applications_admin_manage" on public.partnership_applications;
create policy "partnership_applications_admin_manage"
  on public.partnership_applications for select
  using (public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

drop policy if exists "partnership_applications_admin_update" on public.partnership_applications;
create policy "partnership_applications_admin_update"
  on public.partnership_applications for update
  using (public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

-- 3. Growth Experiments & Campaign Attribution
create table if not exists public.growth_experiments (
  id uuid primary key default gen_random_uuid(),
  experiment_key text not null unique check (experiment_key ~ '^[a-z0-9_-]{3,64}$'),
  name text not null,
  hypothesis text not null default '',
  target_route text not null default '/',
  channel text not null default 'organic',
  status text not null default 'draft' check (status in ('draft', 'running', 'paused', 'completed')),
  variants jsonb not null default '[{"key":"control","label":"Control"},{"key":"variant_b","label":"Variant B"}]'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_growth_experiments_updated_at on public.growth_experiments;
create trigger trg_growth_experiments_updated_at
  before update on public.growth_experiments
  for each row execute function public.set_updated_at();

alter table public.growth_experiments enable row level security;

drop policy if exists "growth_experiments_public_read_running" on public.growth_experiments;
create policy "growth_experiments_public_read_running"
  on public.growth_experiments for select
  using (status = 'running' or public.is_admin());

drop policy if exists "growth_experiments_admin_manage" on public.growth_experiments;
create policy "growth_experiments_admin_manage"
  on public.growth_experiments for all
  using (public.has_admin_tier(array['super_admin', 'admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin']));

create table if not exists public.growth_attribution_events (
  id uuid primary key default gen_random_uuid(),
  utm_source text,
  utm_medium text,
  utm_campaign text,
  experiment_key text,
  variant_key text,
  landing_path text not null default '/',
  country_code text not null default 'GLOBAL',
  event_name text not null check (
    event_name in ('landing_view', 'cta_click', 'customer_registration', 'brand_registration', 'ad_enquiry', 'partnership_submitted', 'referral_signup')
  ),
  user_id uuid references public.profiles(id) on delete set null,
  session_fingerprint text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_growth_attr_created on public.growth_attribution_events(created_at desc);
create index if not exists idx_growth_attr_exp on public.growth_attribution_events(experiment_key, variant_key, event_name);
create index if not exists idx_growth_attr_campaign on public.growth_attribution_events(utm_source, utm_campaign);

alter table public.growth_attribution_events enable row level security;

drop policy if exists "growth_attr_public_insert" on public.growth_attribution_events;
create policy "growth_attr_public_insert"
  on public.growth_attribution_events for insert
  with check (true);

drop policy if exists "growth_attr_admin_read" on public.growth_attribution_events;
create policy "growth_attr_admin_read"
  on public.growth_attribution_events for select
  using (public.has_admin_tier(array['super_admin', 'admin', 'finance_admin']));

-- 4. Email Templates, Localization & Unsubscribe Controls
alter table public.newsletter_subscribers
  add column if not exists unsubscribe_token text not null default encode(gen_random_bytes(16), 'hex'),
  add column if not exists unsubscribed_at timestamptz,
  add column if not exists preferred_language text not null default 'en',
  add column if not exists preferred_currency text not null default 'USD';

create unique index if not exists idx_newsletter_unsub_token on public.newsletter_subscribers(unsubscribe_token);

create table if not exists public.email_templates (
  template_key text primary key check (
    template_key in ('welcome_customer', 'brand_registration', 'verification_update', 'customer_newsletter', 'partnership_notification')
  ),
  subject text not null,
  preview_text text not null default '',
  body_markdown text not null,
  category text not null check (category in ('transactional', 'marketing')),
  is_active boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_email_templates_updated_at on public.email_templates;
create trigger trg_email_templates_updated_at
  before update on public.email_templates
  for each row execute function public.set_updated_at();

alter table public.email_templates enable row level security;

drop policy if exists "email_templates_admin_manage" on public.email_templates;
create policy "email_templates_admin_manage"
  on public.email_templates for all
  using (public.has_admin_tier(array['super_admin', 'admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin']));

insert into public.email_templates (template_key, subject, preview_text, body_markdown, category)
values
  ('welcome_customer', 'Welcome to BRANDORA — Discover Verified Global Brands', 'Save favorites, compare offers, and shop official stores.', 'Welcome to BRANDORA. Explore verified global brands, bookmark favorites, and visit official websites directly.', 'transactional'),
  ('brand_registration', 'BRANDORA Brand Submission Received', 'Our verification team reviews official domains and business emails.', 'Thank you for submitting your brand to BRANDORA. Upload verification proof from your Brand Dashboard to accelerate approval.', 'transactional'),
  ('verification_update', 'Your BRANDORA Verification Status Updated', 'Review your brand verification badge and renewal schedule.', 'Your brand verification status has been updated by our review team. Visit your Brand Dashboard to view full decision notes.', 'transactional'),
  ('customer_newsletter', 'BRANDORA Weekly Dispatch — Newly Verified Brands & Guides', 'Curated brand launches and international buying guides.', 'Discover newly verified independent labels and product guides across global markets. Manage or unsubscribe anytime using the link below.', 'marketing'),
  ('partnership_notification', 'BRANDORA Partnership Inquiry Update', 'Status update on your international or merchant partnership application.', 'Thank you for contacting BRANDORA Business Development. An administrator will follow up with next steps.', 'transactional')
on conflict (template_key) do nothing;

create table if not exists public.email_dispatches (
  id uuid primary key default gen_random_uuid(),
  template_key text not null references public.email_templates(template_key) on delete cascade,
  recipient_email text not null,
  category text not null check (category in ('transactional', 'marketing')),
  status text not null default 'queued' check (status in ('queued', 'sent', 'skipped_unsubscribed', 'failed')),
  metadata jsonb not null default '{}'::jsonb,
  triggered_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_dispatches_created on public.email_dispatches(created_at desc);

alter table public.email_dispatches enable row level security;

drop policy if exists "email_dispatches_admin_only" on public.email_dispatches;
create policy "email_dispatches_admin_only"
  on public.email_dispatches for all
  using (public.has_admin_tier(array['super_admin', 'admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin']));
