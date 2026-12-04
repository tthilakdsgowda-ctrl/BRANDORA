-- Phase 20: BRANDORA COMMUNITY (Social Commerce, Creator Discovery, Posts & Moderation)
-- Integrates cleanly with profiles, brands, products, categories, collections, and admin_audit_logs.

-- 1. Community Profiles (Public or Private visibility controls)
create table if not exists public.community_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text not null check (char_length(trim(display_name)) >= 2),
  avatar_url text,
  bio text not null default '',
  country text not null default '',
  favourite_categories text[] not null default '{}',
  favourite_brand_ids uuid[] not null default '{}',
  is_public boolean not null default true,
  is_creator boolean not null default false,
  followers_count integer not null default 0 check (followers_count >= 0),
  following_count integer not null default 0 check (following_count >= 0),
  posts_count integer not null default 0 check (posts_count >= 0),
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_comm_profiles_username on public.community_profiles(username);
create index if not exists idx_comm_profiles_creator on public.community_profiles(is_creator, is_public);

drop trigger if exists trg_community_profiles_updated_at on public.community_profiles;
create trigger trg_community_profiles_updated_at
  before update on public.community_profiles
  for each row execute function public.set_updated_at();

alter table public.community_profiles enable row level security;

drop policy if exists "community_profiles_visibility" on public.community_profiles;
create policy "community_profiles_visibility"
  on public.community_profiles for select
  using ((is_public = true and is_suspended = false) or auth.uid() = user_id or public.is_admin());

drop policy if exists "community_profiles_owner_manage" on public.community_profiles;
create policy "community_profiles_owner_manage"
  on public.community_profiles for all
  using (auth.uid() = user_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (auth.uid() = user_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

-- 2. User Follows & User Blocks
create table if not exists public.user_follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (follower_id, following_id),
  check (follower_id <> following_id)
);

create index if not exists idx_user_follows_following on public.user_follows(following_id);

alter table public.user_follows enable row level security;

drop policy if exists "user_follows_read" on public.user_follows;
create policy "user_follows_read"
  on public.user_follows for select
  using (true);

drop policy if exists "user_follows_own_manage" on public.user_follows;
create policy "user_follows_own_manage"
  on public.user_follows for all
  using (auth.uid() = follower_id)
  with check (auth.uid() = follower_id);

create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.user_blocks enable row level security;

drop policy if exists "user_blocks_own" on public.user_blocks;
create policy "user_blocks_own"
  on public.user_blocks for all
  using (auth.uid() = blocker_id or public.is_admin())
  with check (auth.uid() = blocker_id);

-- 3. Community Posts & Post Images (with Mandatory Content Disclosures)
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  post_type text not null check (
    post_type in ('brand_recommendation', 'product_discovery', 'fashion_inspiration', 'technology_discovery', 'lifestyle_discovery', 'shopping_guide')
  ),
  title text not null check (char_length(trim(title)) >= 3),
  description text not null check (char_length(trim(description)) >= 10),
  brand_id uuid references public.brands(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  category text not null default 'Lifestyle',
  external_url text,
  disclosure_type text not null default 'organic' check (
    disclosure_type in ('organic', 'sponsored', 'affiliate', 'paid_partnership')
  ),
  disclosure_note text not null default '',
  likes_count integer not null default 0 check (likes_count >= 0),
  comments_count integer not null default 0 check (comments_count >= 0),
  saves_count integer not null default 0 check (saves_count >= 0),
  shares_count integer not null default 0 check (shares_count >= 0),
  moderation_status text not null default 'published' check (
    moderation_status in ('published', 'under_review', 'removed', 'appealed')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_comm_posts_feed on public.community_posts(moderation_status, created_at desc);
create index if not exists idx_comm_posts_author on public.community_posts(author_id, created_at desc);

drop trigger if exists trg_community_posts_updated_at on public.community_posts;
create trigger trg_community_posts_updated_at
  before update on public.community_posts
  for each row execute function public.set_updated_at();

alter table public.community_posts enable row level security;

drop policy if exists "community_posts_public_or_owner" on public.community_posts;
create policy "community_posts_public_or_owner"
  on public.community_posts for select
  using (moderation_status = 'published' or auth.uid() = author_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

drop policy if exists "community_posts_author_manage" on public.community_posts;
create policy "community_posts_author_manage"
  on public.community_posts for all
  using (auth.uid() = author_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (auth.uid() = author_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

create table if not exists public.community_post_images (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  image_url text not null,
  alt_text text not null default '',
  sort_order integer not null default 0
);

alter table public.community_post_images enable row level security;

drop policy if exists "community_post_images_read" on public.community_post_images;
create policy "community_post_images_read"
  on public.community_post_images for select
  using (true);

drop policy if exists "community_post_images_author_insert" on public.community_post_images;
create policy "community_post_images_author_insert"
  on public.community_post_images for insert
  with check (
    exists (select 1 from public.community_posts cp where cp.id = community_post_images.post_id and cp.author_id = auth.uid())
  );

-- 4. Likes, Comments (+ Replies), Saves, Collection Followers
create table if not exists public.community_post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

alter table public.community_post_likes enable row level security;

drop policy if exists "community_post_likes_read" on public.community_post_likes;
create policy "community_post_likes_read" on public.community_post_likes for select using (true);

drop policy if exists "community_post_likes_own" on public.community_post_likes;
create policy "community_post_likes_own"
  on public.community_post_likes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.community_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_comment_id uuid references public.community_post_comments(id) on delete cascade,
  body text not null check (char_length(trim(body)) >= 1 and char_length(body) <= 1000),
  moderation_status text not null default 'visible' check (moderation_status in ('visible', 'hidden')),
  created_at timestamptz not null default now()
);

create index if not exists idx_comm_comments_post on public.community_post_comments(post_id, created_at asc);

alter table public.community_post_comments enable row level security;

drop policy if exists "community_comments_visible_read" on public.community_post_comments;
create policy "community_comments_visible_read"
  on public.community_post_comments for select
  using (moderation_status = 'visible' or auth.uid() = user_id or public.is_admin());

drop policy if exists "community_comments_own_manage" on public.community_post_comments;
create policy "community_comments_own_manage"
  on public.community_post_comments for all
  using (auth.uid() = user_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (auth.uid() = user_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

create table if not exists public.community_post_saves (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

alter table public.community_post_saves enable row level security;

drop policy if exists "community_post_saves_own" on public.community_post_saves;
create policy "community_post_saves_own"
  on public.community_post_saves for all
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id);

create table if not exists public.collection_followers (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (collection_id, user_id)
);

alter table public.collection_followers enable row level security;

drop policy if exists "collection_followers_read" on public.collection_followers;
create policy "collection_followers_read" on public.collection_followers for select using (true);

drop policy if exists "collection_followers_own" on public.collection_followers;
create policy "collection_followers_own"
  on public.collection_followers for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. BRANDORA Creators, Content Reports & Moderation History + Appeals
create table if not exists public.creator_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) >= 2),
  handle text not null check (handle ~ '^[a-z0-9_]{3,30}$'),
  niche text not null,
  portfolio_url text not null check (portfolio_url ~ '^https://'),
  pitch text not null check (char_length(trim(pitch)) >= 20),
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'approved', 'rejected')),
  admin_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.creator_applications enable row level security;

drop policy if exists "creator_apps_own_or_admin" on public.creator_applications;
create policy "creator_apps_own_or_admin"
  on public.creator_applications for all
  using (auth.uid() = user_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (auth.uid() = user_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

create table if not exists public.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'user', 'collection', 'creator')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'inappropriate_comment', 'malicious_link', 'copyright', 'abuse', 'undisclosed_sponsorship', 'other')),
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'under_review', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);

alter table public.community_reports enable row level security;

drop policy if exists "community_reports_own_insert_admin_read" on public.community_reports;
create policy "community_reports_own_insert_admin_read"
  on public.community_reports for select
  using (auth.uid() = reporter_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

drop policy if exists "community_reports_insert" on public.community_reports;
create policy "community_reports_insert"
  on public.community_reports for insert
  with check (auth.uid() = reporter_id);

create table if not exists public.community_moderation_actions (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('post', 'comment', 'user', 'collection', 'creator')),
  target_id uuid not null,
  action text not null check (
    action in ('remove_post', 'restore_post', 'hide_comment', 'suspend_user', 'approve_appeal', 'reject_appeal', 'dismiss_report')
  ),
  moderator_id uuid references public.profiles(id) on delete set null,
  reason text not null default '',
  appeal_text text,
  appeal_status text not null default 'none' check (appeal_status in ('none', 'submitted', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.community_moderation_actions enable row level security;

drop policy if exists "community_mod_actions_admin_only" on public.community_moderation_actions;
create policy "community_mod_actions_admin_only"
  on public.community_moderation_actions for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'moderator']));
