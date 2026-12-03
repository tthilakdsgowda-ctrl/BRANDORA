# BRANDORA — Complete Design Handoff for Development

**Target Stack:** Next.js (App Router + TypeScript) · Tailwind CSS · Supabase (Auth, PostgreSQL, Storage, RLS)  
**Interactive Prototype:** [`../index.html`](../index.html) · **Tailwind Config:** [`tailwind.config.ts`](tailwind.config.ts)

---

## 1. Visual System & Typography

### 1.1 Colour Tokens
| Token | Hex | Tailwind Class | Usage |
| :--- | :--- | :--- | :--- |
| Primary Background | `#FFFFFF` | `bg-brand-white` | Main page canvas, product cards, modals |
| Primary Text | `#111111` | `text-brand-black` | Headings, primary copy, dark CTA buttons |
| Secondary Background | `#F5F6F8` | `bg-brand-mist` | Section containers, sidebars, product image stages |
| Primary Accent | `#315CF5` | `bg-brand-blue` / `text-brand-blue` | Primary CTAs, active tabs, verified links |
| Premium Accent | `#C9A45C` | `bg-brand-gold` / `text-brand-gold` | Editorial dividers, premium tier & verified highlights |
| Secondary Text | `#6B7280` | `text-brand-muted` | Descriptions, metadata, table sub-labels |

### 1.2 Typography (`next/font/google`)
Configure `Manrope` (weights `600`, `700`, `800`) and `Inter` (weights `400`, `500`, `600`, `700`) in `src/app/layout.tsx`:
* **Headings (`font-heading`):** `Manrope` — H1 (`36–56px`, `-0.03em`), H2 (`28px`, `-0.025em`), H3 (`22px`, `-0.015em`).
* **Body (`font-sans`):** `Inter` Regular (`400`) — `16px` (`1.6` line-height), `14px` UI descriptions.
* **Buttons (`font-medium`):** `Inter Medium (500)` — `14px` standard, `15px` large CTA, `13px` compact.

---

## 2. Responsive Breakpoints & Navigation Architecture

### 2.1 Grid & Breakpoints
* **Desktop (`>= 1040px`):** `max-w-[1280px]` container, `28px` horizontal padding, 4-column product grids (`grid-cols-4`), 248px sticky dashboard sidebar.
* **Tablet (`720px – 1039px`):** 2-column grids (`grid-cols-2`), collapsible mobile drawer menu replaces horizontal nav, stacked dashboard sidebar.
* **Mobile (`< 720px`):** 1-column grids (`grid-cols-1`), `16–18px` padding, stacked hero search bar (`input` + full-width `Search` CTA), touch-friendly `42px+` interactive targets.

### 2.2 Global Navigation Map (All 16 Pages)
| # | Page | Next.js App Router Path | Access |
| :--- | :--- | :--- | :--- |
| 1 | Homepage | `/` (`src/app/page.tsx`) | Public |
| 2 | Explore Brands | `/brands` | Public |
| 3 | Brand Profile | `/brands/[slug]` | Public |
| 4 | Explore Products | `/products` | Public |
| 5 | Product Details | `/products/[slug]` | Public |
| 6 | Categories | `/categories` (and `/categories/[slug]`) | Public |
| 7 | Trending | `/trending` | Public |
| 8 | Deals & Offers | `/deals` | Public |
| 9 | Search Results | `/search?q=...` | Public |
| 10 | Advertise With Us | `/advertise` | Public |
| 11 | Pricing | `/pricing` | Public |
| 12 | Login & Registration | `/auth` (`/login`, `/register`) | Public |
| 13 | Customer Dashboard | `/dashboard/customer` | Auth (`shopper`) |
| 14 | Brand Dashboard | `/dashboard/brand` | Auth (`brand_admin`) |
| 15 | Advertising Dashboard | `/dashboard/advertising` | Auth (`brand_admin`, `advertiser`) |
| 16 | Admin Dashboard | `/dashboard/admin` | Auth (`platform_admin`) |

---

## 3. Reusable Component Library (`src/components/`)

1. **`<SiteHeader />` & `<MobileDrawer />`** — Sticky frosted bar (`backdrop-blur-lg`), Primary Logo SVG, 6 primary nav links, Search trigger, Wishlist counter badge, Role switcher / Sign In CTA.
2. **`<HeroSearchBar />`** — Elevated rounded search input with Enter-key routing to `/search?q=`.
3. **`<BrandCard />`** — Monogram/logo box, brand name, `VerifiedBadge`, country & category meta, tagline, follower count, `Follow` toggle, optional `SponsoredBadge` (strictly rendered when `placement === 'sponsored'`).
4. **`<ProductCard />`** — `4:3` `#F5F6F8` studio frame, savings badge, Wishlist heart button, brand link, rating, title, price + strikethrough original price, offer count indicator.
5. **`<OfferComparisonTable />`** — Renders multi-merchant comparison rows **only when ≥ 2 verified merchant records exist**; otherwise displays transparent single-official-source notice.
6. **`<SponsoredBadge />`** — High-contrast `#111111` pill (`SPONSORED`, uppercase `10px`, `tracking-[0.08em]`).
7. **`<DashboardShell />`** — Reusable 248px sidebar + responsive content panel shared across Customer, Brand, Advertising, and Admin dashboards.
8. **`<AIShoppingDrawer />`** — Floating trigger + accessible dialog (`role="dialog"`) querying organic product search endpoints.

---

## 4. Advertisement Integrity & Search Rules

1. **Mandatory `SPONSORED` Labelling:** Every paid placement (`Homepage Sponsored Brands`, `Category Spotlight`, `Search Sponsored Card`, `Sponsored Deal`) MUST render `<SponsoredBadge />`.
2. **Strict Query Separation:** Organic search queries (`/api/search` / Supabase full-text search) query `brands` and `products` ordered strictly by organic relevance, rating, and verified completeness — **never joined or boosted by `ad_campaigns` spend or bids**.
3. **Isolated Sponsored Slot:** Sponsored placements are fetched via a separate `getActiveSponsoredPlacement(context)` call and rendered in an explicitly demarcated container above or separate from organic results.

---

## 5. Supabase Database Schema Blueprint

```sql
-- 1. User Profiles (extends auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'shopper' check (role in ('shopper', 'brand_admin', 'advertiser', 'platform_admin')),
  preferred_currency text default 'USD',
  region text default 'Global',
  created_at timestamptz default now()
);

-- 2. Brands Directory
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id),
  slug text unique not null,
  name text not null,
  tagline text,
  description text,
  country text not null,
  category text not null,
  official_url text not null,
  logo_url text,
  cover_url text,
  verified boolean not null default false,
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz default now()
);

-- 3. Products Catalog (Organic Index)
create table public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  slug text unique not null,
  title text not null,
  category text not null,
  price_cents integer not null,
  original_price_cents integer,
  availability text not null default 'In Stock',
  description text,
  specs jsonb default '[]'::jsonb,
  images jsonb default '[]'::jsonb,
  moderation_status text not null default 'pending' check (moderation_status in ('pending', 'published', 'flagged')),
  created_at timestamptz default now()
);

-- 4. Verified Multi-Merchant Offers (Only reliable verified rows)
create table public.product_offers (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  merchant_name text not null,
  merchant_type text not null check (merchant_type in ('Official', 'Authorized')),
  price_cents integer not null,
  shipping_summary text,
  warranty_summary text,
  offer_url text not null,
  verified_at timestamptz default now()
);

-- 5. Deals & Offers
create table public.deals (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  discount_label text not null,
  promo_code text,
  expires_at timestamptz not null,
  is_sponsored boolean not null default false,
  verified boolean not null default true
);

-- 6. Saved Items & Followed Brands (Customer Dashboard)
create table public.saved_products (
  user_id uuid references public.profiles(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, product_id)
);

create table public.favourite_brands (
  user_id uuid references public.profiles(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, brand_id)
);

-- 7. Advertising Campaigns (Strictly isolated from organic search)
create table public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  placement text not null check (placement in ('homepage_sponsored_brands', 'category_spotlight', 'search_sponsored_card')),
  budget_cents integer not null,
  spent_cents integer not null default 0,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'active', 'paused', 'completed', 'rejected')),
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  is_sponsored boolean not null default true check (is_sponsored = true)
);
```

### Key RLS Policies to Enforce
* Public `SELECT` on `brands` (`approval_status = 'approved'`) and `products` (`moderation_status = 'published'`).
* `saved_products` and `favourite_brands` restricted to `auth.uid() = user_id`.
* `ad_campaigns` writable only by the owning `brand.owner_id` and approvable only by `role = 'platform_admin'`.
* Check constraint `is_sponsored = true` guarantees every ad campaign record is explicitly marked as sponsored at the database level.
