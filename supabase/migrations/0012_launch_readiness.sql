-- Phase 14: Launch Readiness Additions
-- Newsletter subscriber persistence with strict RLS and launch performance indexes.

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  source text not null default 'homepage',
  consent_granted boolean not null default true,
  subscribed_at timestamptz not null default now()
);

alter table public.newsletter_subscribers enable row level security;

drop policy if exists "newsletter_public_insert" on public.newsletter_subscribers;
create policy "newsletter_public_insert"
  on public.newsletter_subscribers for insert
  with check (consent_granted = true);

drop policy if exists "newsletter_admin_read" on public.newsletter_subscribers;
create policy "newsletter_admin_read"
  on public.newsletter_subscribers for select
  using (public.is_admin());

-- Additional launch performance indexes for public catalog & compliance sorting
create index if not exists idx_brands_public_discovery
  on public.brands (approval_status, is_verified, country)
  where approval_status = 'approved';

create index if not exists idx_products_public_catalog
  on public.products (listing_status, brand_id, created_at desc)
  where listing_status = 'published';
