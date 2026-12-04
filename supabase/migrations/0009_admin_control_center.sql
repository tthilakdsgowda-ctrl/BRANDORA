-- ============================================================================
-- BRANDORA Phase 10: Admin Control Center (RBAC, Moderation Reports, Content, Audit)
-- Extends profiles, categories, and audit_logs without duplicating tables
-- ============================================================================

-- 1. Extend profiles with granular admin sub-roles & account lifecycle status
alter table public.profiles
  add column if not exists admin_role text,
  add column if not exists account_status text not null default 'active',
  add column if not exists suspension_reason text,
  add column if not exists deletion_requested_at timestamptz;

alter table public.profiles drop constraint if exists profiles_admin_role_check;
alter table public.profiles add constraint profiles_admin_role_check check (
  admin_role is null or admin_role in ('super_admin', 'admin', 'moderator', 'finance_admin', 'support_admin')
);

alter table public.profiles drop constraint if exists profiles_account_status_check;
alter table public.profiles add constraint profiles_account_status_check check (
  account_status in ('active', 'suspended', 'deletion_requested', 'deleted')
);

-- Update existing admin helper to require active account status
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and account_status = 'active'
  );
$$;

create or replace function public.has_admin_tier(allowed_tiers text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and account_status = 'active'
      and coalesce(admin_role, 'super_admin') = any(allowed_tiers)
  );
$$;

-- Prevent ordinary users from escalating role, admin_role, or restoring a suspended account
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_is_admin boolean;
  caller_is_super boolean;
begin
  select exists(
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and account_status = 'active'
  ) into caller_is_admin;

  select exists(
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and account_status = 'active'
      and coalesce(admin_role, 'super_admin') = 'super_admin'
  ) into caller_is_super;

  if new.role is distinct from old.role or new.admin_role is distinct from old.admin_role then
    if not coalesce(caller_is_super, false) then
      raise exception 'Unauthorized: role or admin_role changes require super_admin privileges';
    end if;
  end if;

  if new.account_status is distinct from old.account_status then
    -- Users may request their own deletion; suspension/restoration requires active admin
    if not (new.account_status = 'deletion_requested' and auth.uid() = old.id)
       and not coalesce(caller_is_admin, false) then
      raise exception 'Unauthorized: account status changes require administrator privileges';
    end if;
  end if;

  return new;
end;
$$;

-- 2. Extend categories with subcategory hierarchy & visibility toggle
alter table public.categories
  add column if not exists parent_id uuid references public.categories(id) on delete set null,
  add column if not exists is_active boolean not null default true,
  add column if not exists country_focus text;

-- 3. Platform Content Management table (banners, countries, collections, editorial)
create table if not exists public.platform_content (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (
    content_type in (
      'banner',
      'country',
      'featured_brand',
      'trending_brand',
      'trending_product',
      'collection',
      'editorial'
    )
  ),
  title text not null check (char_length(trim(title)) >= 1),
  subtitle text not null default '',
  body text not null default '',
  image_url text,
  link_url text,
  country_code text,
  ref_entity_id uuid,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_platform_content_updated_at on public.platform_content;
create trigger trg_platform_content_updated_at
  before update on public.platform_content
  for each row execute function public.set_updated_at();

alter table public.platform_content enable row level security;

drop policy if exists "platform_content_public_read" on public.platform_content;
create policy "platform_content_public_read"
  on public.platform_content for select
  using (is_active = true or public.is_admin());

drop policy if exists "platform_content_admin_manage" on public.platform_content;
create policy "platform_content_admin_manage"
  on public.platform_content for all
  using (public.has_admin_tier(array['super_admin', 'admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin']));

-- 4. Moderation Reports table (reported customer accounts, brands, products)
create table if not exists public.moderation_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  target_type text not null check (target_type in ('customer', 'brand', 'product')),
  target_id uuid not null,
  reason text not null check (char_length(trim(reason)) >= 3),
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'under_review', 'resolved', 'dismissed')),
  resolution_note text,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mod_reports_target on public.moderation_reports(target_type, target_id, status);

drop trigger if exists trg_moderation_reports_updated_at on public.moderation_reports;
create trigger trg_moderation_reports_updated_at
  before update on public.moderation_reports
  for each row execute function public.set_updated_at();

alter table public.moderation_reports enable row level security;

drop policy if exists "moderation_reports_insert_auth" on public.moderation_reports;
create policy "moderation_reports_insert_auth"
  on public.moderation_reports for insert
  to authenticated
  with check (auth.uid() = reporter_id);

drop policy if exists "moderation_reports_admin_read" on public.moderation_reports;
create policy "moderation_reports_admin_read"
  on public.moderation_reports for select
  using (public.is_admin() or auth.uid() = reporter_id);

drop policy if exists "moderation_reports_admin_update" on public.moderation_reports;
create policy "moderation_reports_admin_update"
  on public.moderation_reports for update
  using (public.has_admin_tier(array['super_admin', 'admin', 'moderator', 'support_admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'moderator', 'support_admin']));

-- 5. Extend audit_logs with previous_value, new_value, and reason for sensitive actions
alter table public.audit_logs
  add column if not exists previous_value jsonb,
  add column if not exists new_value jsonb,
  add column if not exists reason text;

create index if not exists idx_audit_logs_entity on public.audit_logs(entity_type, entity_id, created_at desc);

create or replace function public.record_audit_log(
  p_brand_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_previous_value jsonb default null,
  p_new_value jsonb default null,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (
    actor_id, brand_id, action, entity_type, entity_id, metadata, previous_value, new_value, reason
  )
  values (
    auth.uid(), p_brand_id, p_action, p_entity_type, p_entity_id, p_metadata, p_previous_value, p_new_value, p_reason
  );
end;
$$;
