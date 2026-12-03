-- ============================================================================
-- BRANDORA — Phase 7 Migration 0006: Brand Registration, Workflow, Subscriptions & Audit
-- Reuses existing Phase 4/5/6 tables cleanly without duplicating structures.
-- ============================================================================

-- 1. Extend brands with contact details & all 6 lifecycle statuses
alter table public.brands
  add column if not exists business_email text not null default '',
  add column if not exists contact_person text not null default '',
  add column if not exists contact_phone text not null default '';

-- Migrate any legacy 'pending' rows to 'submitted' before updating check constraint
update public.brands set approval_status = 'submitted' where approval_status = 'pending';

alter table public.brands drop constraint if exists brands_approval_status_check;
alter table public.brands
  add constraint brands_approval_status_check
  check (approval_status in ('draft', 'submitted', 'under_review', 'approved', 'rejected', 'suspended'));

alter table public.brands alter column approval_status set default 'draft';

-- Update moderation integrity trigger to enforce 6-state lifecycle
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
      if new.approval_status not in ('draft', 'submitted') then
        new.approval_status := 'draft';
      end if;
      new.is_verified := false;
    end if;
  elsif tg_op = 'UPDATE' then
    if not coalesce(caller_is_admin, false) then
      if new.approval_status is distinct from old.approval_status then
        if not (old.approval_status in ('draft', 'rejected') and new.approval_status = 'submitted') then
          raise exception 'Only administrators can set brand status to %', new.approval_status;
        end if;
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

-- Update brands INSERT RLS policy so owners can insert 'draft' or 'submitted'
drop policy if exists "brands_insert_owner_only" on public.brands;
create policy "brands_insert_owner_only"
  on public.brands for insert
  with check (
    auth.uid() = owner_id
    and public.is_brand_owner_role()
    and approval_status in ('draft', 'submitted')
    and is_verified = false
  );

-- 2. Verification supporting evidence & private bucket
alter table public.brand_verification_requests
  add column if not exists evidence_url text,
  add column if not exists evidence_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'verification-evidence',
  'verification-evidence',
  false,
  10485760,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "verification_evidence_owner_or_admin_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'verification-evidence'
    and (
      public.is_admin()
      or public.owns_brand((storage.foldername(name))[1]::uuid)
    )
  );

create policy "verification_evidence_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'verification-evidence'
    and (
      public.is_admin()
      or public.owns_brand((storage.foldername(name))[1]::uuid)
    )
  );

-- 3. Align subscriptions with Free & Pro plans + server-enforced product limits
alter table public.subscriptions
  add column if not exists product_limit integer not null default 10;

alter table public.subscriptions drop constraint if exists subscriptions_plan_check;
alter table public.subscriptions
  add constraint subscriptions_plan_check
  check (plan in ('free', 'pro', 'premium', 'featured'));

-- Auto-provision a Free subscription whenever a brand is created
create or replace function public.provision_free_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.subscriptions (brand_id, owner_id, plan, billing_cycle, status, product_limit)
  values (new.id, new.owner_id, 'free', 'monthly', 'active', 10)
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists trg_brands_provision_free_sub on public.brands;
create trigger trg_brands_provision_free_sub
  after insert on public.brands
  for each row execute function public.provision_free_subscription();

-- 4. Security Audit Logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  brand_id uuid references public.brands(id) on delete cascade,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_brand_time on public.audit_logs(brand_id, created_at desc);
create index if not exists idx_audit_logs_actor on public.audit_logs(actor_id, created_at desc);

alter table public.audit_logs enable row level security;

create policy "audit_logs_read_owner_or_admin"
  on public.audit_logs for select
  using (public.is_admin() or public.owns_brand(brand_id));

create or replace function public.record_audit_log(
  p_brand_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (actor_id, brand_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), p_brand_id, p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
end;
$$;
