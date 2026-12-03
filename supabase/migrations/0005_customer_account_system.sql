-- ============================================================================
-- BRANDORA — Phase 6 Migration 0005: Customer Account & Personalization System
-- ============================================================================

-- 1. Extend profiles with personalization, preferences, and privacy consent
alter table public.profiles
  add column if not exists country text not null default 'Global',
  add column if not exists preferred_language text not null default 'en',
  add column if not exists interests text[] not null default '{}',
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists notification_preferences jsonb not null default '{"brand_updates": true, "new_products": true, "saved_availability": true, "account_security": true}'::jsonb,
  add column if not exists privacy_consent jsonb not null default '{"personalization": true, "recently_viewed": true, "marketing_emails": false}'::jsonb;

-- 2. Custom Collections & Collection Items
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_collections_user on public.collections(user_id);

create trigger trg_collections_updated_at
  before update on public.collections
  for each row execute function public.set_updated_at();

alter table public.collections enable row level security;

create policy "collections_own_all"
  on public.collections for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.collection_items (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint chk_collection_item_xor check ((brand_id is not null) <> (product_id is not null))
);

create unique index if not exists uq_collection_brand
  on public.collection_items(collection_id, brand_id) where brand_id is not null;
create unique index if not exists uq_collection_product
  on public.collection_items(collection_id, product_id) where product_id is not null;
create index if not exists idx_collection_items_user on public.collection_items(user_id);

alter table public.collection_items enable row level security;

create policy "collection_items_own_all"
  on public.collection_items for all
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.collections c
      where c.id = collection_id and c.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.collections c
      where c.id = collection_id and c.user_id = auth.uid()
    )
  );

-- 3. Recently Viewed History (Deduplicated per user+item to avoid excessive tracking)
create table if not exists public.recently_viewed (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  constraint chk_recently_viewed_xor check ((brand_id is not null) <> (product_id is not null))
);

create unique index if not exists uq_recent_user_brand
  on public.recently_viewed(user_id, brand_id) where brand_id is not null;
create unique index if not exists uq_recent_user_product
  on public.recently_viewed(user_id, product_id) where product_id is not null;
create index if not exists idx_recent_user_time
  on public.recently_viewed(user_id, viewed_at desc);

alter table public.recently_viewed enable row level security;

create policy "recently_viewed_own_all"
  on public.recently_viewed for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Allow users to delete their own notifications as well as mark them read
drop policy if exists "notifications_own_delete" on public.notifications;
create policy "notifications_own_delete"
  on public.notifications for delete
  using (auth.uid() = user_id);

-- 5. Profile Avatars Storage Bucket (Max 2MB, user-folder isolated)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "avatars_public_read"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "avatars_user_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "avatars_user_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "avatars_user_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
