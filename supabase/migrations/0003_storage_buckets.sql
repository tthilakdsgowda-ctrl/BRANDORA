-- ============================================================================
-- BRANDORA — Phase 4 Migration 0003: Secure Storage Buckets & Object Policies
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('brand-logos', 'brand-logos', true, 2097152, array['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp']),
  ('brand-banners', 'brand-banners', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('product-images', 'product-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('ad-creatives', 'ad-creatives', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public read access for published brand/product/ad assets
create policy "brandora_storage_public_read"
  on storage.objects for select
  using (bucket_id in ('brand-logos', 'brand-banners', 'product-images', 'ad-creatives'));

-- Authenticated brand owners can upload only inside their own <brand_id>/ folder
create policy "brandora_storage_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('brand-logos', 'brand-banners', 'product-images', 'ad-creatives')
    and (
      public.is_admin()
      or public.owns_brand((storage.foldername(name))[1]::uuid)
    )
  );

create policy "brandora_storage_owner_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id in ('brand-logos', 'brand-banners', 'product-images', 'ad-creatives')
    and (
      public.is_admin()
      or public.owns_brand((storage.foldername(name))[1]::uuid)
    )
  );

create policy "brandora_storage_owner_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('brand-logos', 'brand-banners', 'product-images', 'ad-creatives')
    and (
      public.is_admin()
      or public.owns_brand((storage.foldername(name))[1]::uuid)
    )
  );
