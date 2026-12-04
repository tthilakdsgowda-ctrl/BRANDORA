-- Phase 17: BRANDORA BUSINESS NETWORK (Global B2B Directory, Wholesale Enquiries & B2B Messaging)
-- Integrates directly with profiles, brands, subscriptions, payments, and admin_audit_logs.

-- 1. Business Categories (10 core B2B types)
create table if not exists public.business_categories (
  slug text primary key,
  name text not null unique,
  description text not null default '',
  sort_order integer not null default 0
);

alter table public.business_categories enable row level security;

drop policy if exists "business_categories_public_read" on public.business_categories;
create policy "business_categories_public_read"
  on public.business_categories for select
  using (true);

insert into public.business_categories (slug, name, description, sort_order)
values
  ('manufacturers', 'Manufacturers', 'Direct factory and OEM production facilities.', 1),
  ('suppliers', 'Suppliers', 'Raw material, component, and finished-goods suppliers.', 2),
  ('wholesalers', 'Wholesalers', 'Bulk distribution and volume wholesale partners.', 3),
  ('distributors', 'Distributors', 'Authorized regional and international distribution networks.', 4),
  ('retailers', 'Retailers', 'Multi-brand and flagship retail buying organizations.', 5),
  ('importers', 'Importers', 'Licensed cross-border import houses and trade buyers.', 6),
  ('exporters', 'Exporters', 'Export-compliant trade suppliers serving global markets.', 7),
  ('private-label-manufacturers', 'Private-Label Manufacturers', 'White-label, ODM, and bespoke formulation/apparel factories.', 8),
  ('packaging-companies', 'Packaging Companies', 'Sustainable cartons, glass, rigid boxes, and fulfillment packaging.', 9),
  ('logistics-providers', 'Logistics Providers', 'Freight, warehousing, customs clearance, and 3PL fulfillment.', 10)
on conflict (slug) do nothing;

-- 2. Business Profiles
create table if not exists public.business_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  company_name text not null check (char_length(trim(company_name)) >= 2),
  logo_url text,
  country text not null check (char_length(trim(country)) >= 2),
  industry text not null default 'Consumer Goods',
  category_slug text not null references public.business_categories(slug) on delete restrict,
  business_type text not null default 'B2B Manufacturer & Trade',
  description text not null default '',
  official_url text not null check (official_url ~ '^https?://'),
  contact_email text not null check (contact_email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  contact_phone text not null default '',
  capabilities text not null default '',
  min_order_quantity integer not null default 50 check (min_order_quantity >= 1),
  moq_unit text not null default 'units',
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected', 'suspended')),
  verification_status text not null default 'unverified' check (verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  listing_tier text not null default 'free' check (listing_tier in ('free', 'featured', 'premium_supplier', 'sponsored')),
  is_sponsored boolean not null default false,
  sponsored_until timestamptz,
  views_count integer not null default 0 check (views_count >= 0),
  enquiries_count integer not null default 0 check (enquiries_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_b2b_verified_requires_approved check (verification_status <> 'verified' or approval_status = 'approved')
);

create index if not exists idx_b2b_profiles_owner on public.business_profiles(owner_id);
create index if not exists idx_b2b_profiles_filter on public.business_profiles(approval_status, country, category_slug, industry, min_order_quantity);
create index if not exists idx_b2b_profiles_tier on public.business_profiles(listing_tier, is_sponsored);

drop trigger if exists trg_business_profiles_updated_at on public.business_profiles;
create trigger trg_business_profiles_updated_at
  before update on public.business_profiles
  for each row execute function public.set_updated_at();

alter table public.business_profiles enable row level security;

drop policy if exists "business_profiles_public_or_owner_read" on public.business_profiles;
create policy "business_profiles_public_or_owner_read"
  on public.business_profiles for select
  using (approval_status = 'approved' or auth.uid() = owner_id or public.is_admin());

drop policy if exists "business_profiles_owner_insert" on public.business_profiles;
create policy "business_profiles_owner_insert"
  on public.business_profiles for insert
  with check (auth.uid() = owner_id and approval_status = 'pending' and verification_status = 'unverified');

drop policy if exists "business_profiles_owner_update" on public.business_profiles;
create policy "business_profiles_owner_update"
  on public.business_profiles for update
  using (auth.uid() = owner_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (auth.uid() = owner_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

-- 3. Business Products & Services
create table if not exists public.business_products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.business_profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 2),
  product_type text not null default 'Wholesale Supply',
  description text not null default '',
  moq integer not null default 50 check (moq >= 1),
  unit_price_cents integer check (unit_price_cents is null or unit_price_cents >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_b2b_products_biz on public.business_products(business_id, product_type);

alter table public.business_products enable row level security;

drop policy if exists "business_products_public_or_owner" on public.business_products;
create policy "business_products_public_or_owner"
  on public.business_products for select
  using (
    is_active = true
    or exists (
      select 1 from public.business_profiles bp
      where bp.id = business_products.business_id and (bp.owner_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "business_products_owner_manage" on public.business_products;
create policy "business_products_owner_manage"
  on public.business_products for all
  using (
    exists (
      select 1 from public.business_profiles bp
      where bp.id = business_products.business_id and (bp.owner_id = auth.uid() or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.business_profiles bp
      where bp.id = business_products.business_id and (bp.owner_id = auth.uid() or public.is_admin())
    )
  );

-- 4. Business Verification Requests
create table if not exists public.business_verification_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.business_profiles(id) on delete cascade,
  submitted_by uuid not null references public.profiles(id) on delete cascade,
  registration_number text not null check (char_length(trim(registration_number)) >= 2),
  official_domain text not null,
  evidence_path text,
  notes text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_reason text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_b2b_verif_status on public.business_verification_requests(status, created_at desc);

alter table public.business_verification_requests enable row level security;

drop policy if exists "business_verif_owner_or_admin" on public.business_verification_requests;
create policy "business_verif_owner_or_admin"
  on public.business_verification_requests for select
  using (auth.uid() = submitted_by or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

drop policy if exists "business_verif_owner_insert" on public.business_verification_requests;
create policy "business_verif_owner_insert"
  on public.business_verification_requests for insert
  with check (auth.uid() = submitted_by and status = 'pending');

-- 5. Wholesale Enquiries
create table if not exists public.wholesale_enquiries (
  id uuid primary key default gen_random_uuid(),
  sender_user_id uuid not null references public.profiles(id) on delete cascade,
  sender_business_id uuid references public.business_profiles(id) on delete set null,
  recipient_business_id uuid not null references public.business_profiles(id) on delete cascade,
  product_requirements text not null check (char_length(trim(product_requirements)) >= 5),
  required_quantity integer not null check (required_quantity >= 1),
  target_price_cents integer check (target_price_cents is null or target_price_cents >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  destination_country text not null check (char_length(trim(destination_country)) >= 2),
  delivery_requirements text not null default '',
  additional_notes text not null default '',
  attachment_urls jsonb not null default '[]'::jsonb,
  status text not null default 'new' check (
    status in ('new', 'contacted', 'negotiating', 'quotation_sent', 'accepted', 'rejected', 'completed')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_b2b_enquiries_recipient on public.wholesale_enquiries(recipient_business_id, status, created_at desc);
create index if not exists idx_b2b_enquiries_sender on public.wholesale_enquiries(sender_user_id, created_at desc);

drop trigger if exists trg_wholesale_enquiries_updated_at on public.wholesale_enquiries;
create trigger trg_wholesale_enquiries_updated_at
  before update on public.wholesale_enquiries
  for each row execute function public.set_updated_at();

alter table public.wholesale_enquiries enable row level security;

drop policy if exists "wholesale_enquiries_participants_or_admin" on public.wholesale_enquiries;
create policy "wholesale_enquiries_participants_or_admin"
  on public.wholesale_enquiries for select
  using (
    auth.uid() = sender_user_id
    or exists (
      select 1 from public.business_profiles bp
      where bp.id = wholesale_enquiries.recipient_business_id and bp.owner_id = auth.uid()
    )
    or public.is_admin()
  );

drop policy if exists "wholesale_enquiries_sender_insert" on public.wholesale_enquiries;
create policy "wholesale_enquiries_sender_insert"
  on public.wholesale_enquiries for insert
  with check (auth.uid() = sender_user_id and status = 'new');

drop policy if exists "wholesale_enquiries_participant_update" on public.wholesale_enquiries;
create policy "wholesale_enquiries_participant_update"
  on public.wholesale_enquiries for update
  using (
    auth.uid() = sender_user_id
    or exists (
      select 1 from public.business_profiles bp
      where bp.id = wholesale_enquiries.recipient_business_id and bp.owner_id = auth.uid()
    )
    or public.is_admin()
  );

-- 6. Business Conversations
create table if not exists public.business_conversations (
  id uuid primary key default gen_random_uuid(),
  participant_one_id uuid not null references public.profiles(id) on delete cascade,
  participant_two_id uuid not null references public.profiles(id) on delete cascade,
  business_one_id uuid references public.business_profiles(id) on delete set null,
  business_two_id uuid references public.business_profiles(id) on delete set null,
  enquiry_id uuid references public.wholesale_enquiries(id) on delete set null,
  is_blocked boolean not null default false,
  blocked_by uuid references public.profiles(id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (participant_one_id <> participant_two_id)
);

create index if not exists idx_b2b_conv_p1 on public.business_conversations(participant_one_id, last_message_at desc);
create index if not exists idx_b2b_conv_p2 on public.business_conversations(participant_two_id, last_message_at desc);

alter table public.business_conversations enable row level security;

drop policy if exists "business_conv_participants_only" on public.business_conversations;
create policy "business_conv_participants_only"
  on public.business_conversations for all
  using (auth.uid() = participant_one_id or auth.uid() = participant_two_id or public.is_admin())
  with check (auth.uid() = participant_one_id or auth.uid() = participant_two_id or public.is_admin());

-- 7. Business Messages
create table if not exists public.business_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.business_conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) >= 1),
  attachment_url text,
  attachment_name text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_b2b_msg_conv on public.business_messages(conversation_id, created_at asc);

alter table public.business_messages enable row level security;

drop policy if exists "business_messages_conv_participant_only" on public.business_messages;
create policy "business_messages_conv_participant_only"
  on public.business_messages for all
  using (
    exists (
      select 1 from public.business_conversations bc
      where bc.id = business_messages.conversation_id
        and (bc.participant_one_id = auth.uid() or bc.participant_two_id = auth.uid() or public.is_admin())
    )
  )
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.business_conversations bc
      where bc.id = business_messages.conversation_id
        and bc.is_blocked = false
        and (bc.participant_one_id = auth.uid() or bc.participant_two_id = auth.uid())
    )
  );

-- 8. B2B Partnership Opportunities
create table if not exists public.b2b_partnership_opportunities (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.business_profiles(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  opportunity_type text not null check (
    opportunity_type in ('distributor', 'manufacturing', 'wholesale', 'retail', 'private_label', 'international_expansion')
  ),
  title text not null check (char_length(trim(title)) >= 5),
  description text not null check (char_length(trim(description)) >= 15),
  target_countries text[] not null default '{}',
  min_order_requirement text not null default '',
  status text not null default 'open' check (status in ('open', 'paused', 'closed', 'moderated_removed')),
  is_sponsored boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_b2b_opps_type_status on public.b2b_partnership_opportunities(opportunity_type, status, created_at desc);

drop trigger if exists trg_b2b_opportunities_updated_at on public.b2b_partnership_opportunities;
create trigger trg_b2b_opportunities_updated_at
  before update on public.b2b_partnership_opportunities
  for each row execute function public.set_updated_at();

alter table public.b2b_partnership_opportunities enable row level security;

drop policy if exists "b2b_opps_public_open_or_owner" on public.b2b_partnership_opportunities;
create policy "b2b_opps_public_open_or_owner"
  on public.b2b_partnership_opportunities for select
  using (status = 'open' or auth.uid() = owner_id or public.is_admin());

drop policy if exists "b2b_opps_owner_manage" on public.b2b_partnership_opportunities;
create policy "b2b_opps_owner_manage"
  on public.b2b_partnership_opportunities for all
  using (auth.uid() = owner_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (auth.uid() = owner_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

-- 9. Business Reports (Moderation & Abuse)
create table if not exists public.business_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_business_id uuid not null references public.business_profiles(id) on delete cascade,
  conversation_id uuid references public.business_conversations(id) on delete set null,
  reason text not null check (char_length(trim(reason)) >= 5),
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'under_review', 'resolved', 'dismissed')),
  resolution_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_business_reports_updated_at on public.business_reports;
create trigger trg_business_reports_updated_at
  before update on public.business_reports
  for each row execute function public.set_updated_at();

alter table public.business_reports enable row level security;

drop policy if exists "business_reports_reporter_insert" on public.business_reports;
create policy "business_reports_reporter_insert"
  on public.business_reports for insert
  with check (auth.uid() = reporter_id);

drop policy if exists "business_reports_admin_or_reporter_read" on public.business_reports;
create policy "business_reports_admin_or_reporter_read"
  on public.business_reports for select
  using (auth.uid() = reporter_id or public.has_admin_tier(array['super_admin', 'admin', 'moderator']));
