-- ============================================================================
-- BRANDORA — PostgreSQL & RLS Integrity Verification Script
-- Run against a migrated Supabase / PostgreSQL test database (e.g. psql).
-- ============================================================================

begin;

-- 1. Verify all 16 tables exist with RLS enabled
do $$
declare
  tbl text;
  rls_on boolean;
  expected text[] := array[
    'profiles', 'categories', 'brands', 'brand_categories', 'products',
    'product_images', 'favourites', 'campaigns', 'advertisements',
    'subscriptions', 'payments', 'clicks', 'impressions', 'reviews',
    'notifications', 'brand_verification_requests'
  ];
begin
  foreach tbl in array expected loop
    select relrowsecurity into rls_on
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = tbl;

    if rls_on is distinct from true then
      raise exception 'RLS is NOT enabled on public.%', tbl;
    end if;
  end loop;
end $$;

-- 2. Verify unapproved brand cannot be marked verified
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'chk_verified_requires_approved'
  ) then
    raise notice 'Verified constraint chk_verified_requires_approved is present.';
  else
    raise exception 'Missing chk_verified_requires_approved constraint!';
  end if;
end $$;

-- 3. Verify all 4 storage buckets exist
do $$
declare
  bucket_count integer;
begin
  select count(*) into bucket_count
  from storage.buckets
  where id in ('brand-logos', 'brand-banners', 'product-images', 'ad-creatives');

  if bucket_count <> 4 then
    raise exception 'Expected 4 storage buckets, found %', bucket_count;
  end if;
end $$;

rollback;
