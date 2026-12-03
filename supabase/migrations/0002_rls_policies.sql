-- ============================================================================
-- BRANDORA — Phase 4 Migration 0002: Strict Row Level Security (RLS) Policies
-- ============================================================================

-- Helper functions (SECURITY DEFINER avoids recursive RLS loops)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_brand_owner_role()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('brand_owner', 'admin')
  );
$$;

create or replace function public.owns_brand(target_brand_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.brands
    where id = target_brand_id and owner_id = auth.uid()
  );
$$;

-- Enable RLS on ALL 16 tables
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.brand_categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.favourites enable row level security;
alter table public.campaigns enable row level security;
alter table public.advertisements enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.clicks enable row level security;
alter table public.impressions enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.brand_verification_requests enable row level security;

-- 1. PROFILES
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "profiles_update_own_or_admin"
  on public.profiles for update
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- 2. CATEGORIES (public read, admin write)
create policy "categories_public_read"
  on public.categories for select
  using (true);

create policy "categories_admin_manage"
  on public.categories for all
  using (public.is_admin())
  with check (public.is_admin());

-- 3. BRANDS (public reads approved only; owners manage own; admin manages all)
create policy "brands_select_approved_own_or_admin"
  on public.brands for select
  using (approval_status = 'approved' or owner_id = auth.uid() or public.is_admin());

create policy "brands_insert_owner_only"
  on public.brands for insert
  with check (
    auth.uid() = owner_id
    and public.is_brand_owner_role()
    and approval_status = 'pending'
    and is_verified = false
  );

create policy "brands_update_own_or_admin"
  on public.brands for update
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

create policy "brands_delete_own_or_admin"
  on public.brands for delete
  using (owner_id = auth.uid() or public.is_admin());

-- 4. BRAND_CATEGORIES
create policy "brand_categories_select"
  on public.brand_categories for select
  using (
    exists (
      select 1 from public.brands b
      where b.id = brand_id
        and (b.approval_status = 'approved' or b.owner_id = auth.uid() or public.is_admin())
    )
  );

create policy "brand_categories_manage_owner_or_admin"
  on public.brand_categories for all
  using (public.owns_brand(brand_id) or public.is_admin())
  with check (public.owns_brand(brand_id) or public.is_admin());

-- 5. PRODUCTS
create policy "products_select_published_own_or_admin"
  on public.products for select
  using (
    (
      listing_status = 'published'
      and exists (
        select 1 from public.brands b
        where b.id = brand_id and b.approval_status = 'approved'
      )
    )
    or public.owns_brand(brand_id)
    or public.is_admin()
  );

create policy "products_insert_brand_owner"
  on public.products for insert
  with check (public.owns_brand(brand_id) or public.is_admin());

create policy "products_update_brand_owner_or_admin"
  on public.products for update
  using (public.owns_brand(brand_id) or public.is_admin())
  with check (public.owns_brand(brand_id) or public.is_admin());

create policy "products_delete_brand_owner_or_admin"
  on public.products for delete
  using (public.owns_brand(brand_id) or public.is_admin());

-- 6. PRODUCT_IMAGES
create policy "product_images_select"
  on public.product_images for select
  using (
    exists (
      select 1 from public.products p
      where p.id = product_id
        and (p.listing_status = 'published' or public.owns_brand(p.brand_id) or public.is_admin())
    )
  );

create policy "product_images_manage_owner_or_admin"
  on public.product_images for all
  using (
    exists (
      select 1 from public.products p
      where p.id = product_id and (public.owns_brand(p.brand_id) or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.products p
      where p.id = product_id and (public.owns_brand(p.brand_id) or public.is_admin())
    )
  );

-- 7. FAVOURITES (Customer manages only their own)
create policy "favourites_own_select"
  on public.favourites for select
  using (auth.uid() = user_id);

create policy "favourites_own_insert"
  on public.favourites for insert
  with check (auth.uid() = user_id);

create policy "favourites_own_delete"
  on public.favourites for delete
  using (auth.uid() = user_id);

-- 8. CAMPAIGNS
create policy "campaigns_select_own_or_admin"
  on public.campaigns for select
  using (advertiser_id = auth.uid() or public.owns_brand(brand_id) or public.is_admin());

create policy "campaigns_insert_owner"
  on public.campaigns for insert
  with check (
    auth.uid() = advertiser_id
    and public.owns_brand(brand_id)
    and approval_status = 'pending'
  );

create policy "campaigns_update_owner_or_admin"
  on public.campaigns for update
  using (advertiser_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (advertiser_id = auth.uid() and approval_status = 'pending')
  );

-- 9. ADVERTISEMENTS (Public reads approved+active; owners/admin manage)
create policy "ads_select_public_own_or_admin"
  on public.advertisements for select
  using (
    (
      approval_status = 'approved'
      and exists (
        select 1 from public.campaigns c
        where c.id = campaign_id
          and c.approval_status = 'approved'
          and c.campaign_status = 'active'
          and now() between c.start_date and c.end_date
      )
    )
    or public.owns_brand(brand_id)
    or public.is_admin()
  );

create policy "ads_insert_owner"
  on public.advertisements for insert
  with check (public.owns_brand(brand_id) and is_sponsored = true and approval_status = 'pending');

create policy "ads_update_owner_or_admin"
  on public.advertisements for update
  using (public.owns_brand(brand_id) or public.is_admin())
  with check (
    is_sponsored = true
    and (public.is_admin() or (public.owns_brand(brand_id) and approval_status = 'pending'))
  );

-- 10. SUBSCRIPTIONS
create policy "subscriptions_select_own_or_admin"
  on public.subscriptions for select
  using (owner_id = auth.uid() or public.owns_brand(brand_id) or public.is_admin());

create policy "subscriptions_admin_manage"
  on public.subscriptions for all
  using (public.is_admin())
  with check (public.is_admin());

-- 11. PAYMENTS (Strict: ordinary users can ONLY read their own payments; never insert/edit/delete)
create policy "payments_select_own_or_admin"
  on public.payments for select
  using (user_id = auth.uid() or public.is_admin());

create policy "payments_admin_only_write"
  on public.payments for all
  using (public.is_admin())
  with check (public.is_admin());

-- 12 & 13. CLICKS & IMPRESSIONS (Read by brand owner / admin; writes via SECURITY DEFINER RPCs)
create policy "clicks_select_owner_or_admin"
  on public.clicks for select
  using (public.owns_brand(brand_id) or public.is_admin());

create policy "impressions_select_owner_or_admin"
  on public.impressions for select
  using (
    exists (
      select 1 from public.campaigns c
      where c.id = campaign_id and (c.advertiser_id = auth.uid() or public.owns_brand(c.brand_id))
    )
    or public.is_admin()
  );

-- 14. REVIEWS (Public reads published; user manages own)
create policy "reviews_select_published_own_or_admin"
  on public.reviews for select
  using (status = 'published' or user_id = auth.uid() or public.is_admin());

create policy "reviews_insert_own"
  on public.reviews for insert
  with check (auth.uid() = user_id);

create policy "reviews_update_own_or_admin"
  on public.reviews for update
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

create policy "reviews_delete_own_or_admin"
  on public.reviews for delete
  using (auth.uid() = user_id or public.is_admin());

-- 15. NOTIFICATIONS
create policy "notifications_own_select_update"
  on public.notifications for select
  using (user_id = auth.uid() or public.is_admin());

create policy "notifications_own_mark_read"
  on public.notifications for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 16. BRAND_VERIFICATION_REQUESTS
create policy "verification_select_own_or_admin"
  on public.brand_verification_requests for select
  using (requested_by = auth.uid() or public.owns_brand(brand_id) or public.is_admin());

create policy "verification_insert_owner"
  on public.brand_verification_requests for insert
  with check (
    auth.uid() = requested_by
    and public.owns_brand(brand_id)
    and status = 'pending'
  );

create policy "verification_admin_update"
  on public.brand_verification_requests for update
  using (public.is_admin())
  with check (public.is_admin());
