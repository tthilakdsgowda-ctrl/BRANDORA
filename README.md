# BRANDORA — Global Brand Discovery & Shopping Platform

**Tagline:** *Discover. Compare. Connect. Shop.*

BRANDORA is a Next.js App Router, React, TypeScript, and Tailwind CSS frontend application built on the approved Phase 1 Brand Identity and Phase 2 UI/UX Architecture, prepared for Phase 4 Supabase (Auth, PostgreSQL, Storage) and payment integration.

---

## Tech Stack

* **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
* **Styling:** Tailwind CSS (`Manrope` headings, `Inter` body/buttons)
* **Icons:** `lucide-react`
* **Backend Prep:** `@supabase/supabase-js` & `@supabase/ssr` (`src/lib/supabase/`)

---

## Quick Setup Instructions

### 1. Prerequisites
* **Node.js** `18.18+` or `20+`
* **npm**, **pnpm**, or **yarn**

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Variables (Optional for Phase 3; Required in Phase 4)
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Add your Supabase project credentials when ready for Phase 4:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```
*(Without `.env.local`, the application runs cleanly on illustrative sample data in `src/data/catalog.ts` with local browser persistence for favourites and recently viewed items.)*

### 4. Run Development Server & Verify Build
```bash
npm run dev       # Start local dev server at http://localhost:3000
npm run typecheck # Run TypeScript strict type checking
npm run lint      # Run Next.js ESLint checks
npm run build     # Build production bundle
```

---

## App Router Route Structure (All 16 Views)

| Route | Purpose | File |
| :--- | :--- | :--- |
| `/` | Homepage (Hero, Search, Categories, Trending, Featured, Sponsored, Deals, Assistant Preview, Newsletter) | [`src/app/page.tsx`](src/app/page.tsx) |
| `/brands` | Brand Directory with search, country, category & verified filters | [`src/app/brands/page.tsx`](src/app/brands/page.tsx) |
| `/brands/[slug]` | Individual Brand Profile (cover, monogram, origin, social, collection) | [`src/app/brands/[slug]/page.tsx`](src/app/brands/[slug]/page.tsx) |
| `/products` | Product Listing with search, category, price, brand & sorting | [`src/app/products/page.tsx`](src/app/products/page.tsx) |
| `/products/[slug]` | Product Details (gallery, specs, multi-source offer comparison, store link) | [`src/app/products/[slug]/page.tsx`](src/app/products/[slug]/page.tsx) |
| `/categories` | 8 Global Categories (Fashion, Electronics, Beauty, Lifestyle, Sports, Home, Jewellery, Accessories) | [`src/app/categories/page.tsx`](src/app/categories/page.tsx) |
| `/trending` | Trending brands, popular products, new arrivals & categories | [`src/app/trending/page.tsx`](src/app/trending/page.tsx) |
| `/deals` | Deals & Offers with expiration dates and `SPONSORED` separation | [`src/app/deals/page.tsx`](src/app/deals/page.tsx) |
| `/search` | Transparent Search Results (`SPONSORED` banner isolated from organic results) | [`src/app/search/page.tsx`](src/app/search/page.tsx) |
| `/advertise` | Advertising benefits, formats, pricing & validated inquiry form | [`src/app/advertise/page.tsx`](src/app/advertise/page.tsx) |
| `/pricing` | Free, Premium, Featured & Advertising packages + comparison table | [`src/app/pricing/page.tsx`](src/app/pricing/page.tsx) |
| `/auth` | Login, Customer Registration, Brand Registration & Password Recovery | [`src/app/auth/page.tsx`](src/app/auth/page.tsx) |
| `/dashboard/customer` | Customer Dashboard (Profile, Favourite Brands, Saved Products, Recently Viewed) | [`src/app/dashboard/customer/page.tsx`](src/app/dashboard/customer/page.tsx) |
| `/dashboard/brand` | Brand Dashboard (Analytics, Profile, Product Uploads, Links, Ads, Subscription) | [`src/app/dashboard/brand/page.tsx`](src/app/dashboard/brand/page.tsx) |
| `/dashboard/advertising` | Advertising Dashboard (Campaign Builder, Placements, Budget, Analytics) | [`src/app/dashboard/advertising/page.tsx`](src/app/dashboard/advertising/page.tsx) |
| `/dashboard/admin` | Admin Dashboard (Approvals, Moderation, Users, Payments, Revenue Reports) | [`src/app/dashboard/admin/page.tsx`](src/app/dashboard/admin/page.tsx) |

---

## Scope & Phase 4 Readiness Notes

* **Implemented & Functional in Phase 3:** Responsive App Router navigation, mobile drawer, organic search and multi-criteria filtering, sorting, `localStorage` persistence for favourites/wishlist/recently viewed, client-side form validation, loading/error/404 states, and strict `SPONSORED` placement separation.
* **Prepared for Phase 4 (Not Yet Connected to Live Services):** Live Supabase authentication, persistent PostgreSQL CRUD, real-time Stripe payments, and backend AI search/chat are architected in `src/lib/supabase/` and [`design-handoff/DESIGN_HANDOFF.md`](design-handoff/DESIGN_HANDOFF.md) and are clearly disclosed as frontend previews in the UI.

---

## Related Brand & Design Artifacts

* **Phase 1 Brand Guidelines:** [`BRAND_GUIDELINES.md`](BRAND_GUIDELINES.md) · [`brand-book.html`](brand-book.html)
* **Phase 2 Design Handoff & Supabase Schema:** [`design-handoff/DESIGN_HANDOFF.md`](design-handoff/DESIGN_HANDOFF.md)
* **Vector Logo Suite:** [`public/logos/`](public/logos/)
