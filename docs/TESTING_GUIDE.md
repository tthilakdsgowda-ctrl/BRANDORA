# BRANDORA — Testing Guide

## 1. Database & RLS Verification (`psql`)
Run [`tests/rls_and_schema.sql`](../tests/rls_and_schema.sql) against your Supabase PostgreSQL instance after pushing migrations:
```bash
psql "$DATABASE_URL" -f tests/rls_and_schema.sql
```
Checks performed:
* Confirms Row Level Security is enabled on all 16 `public` tables.
* Verifies `chk_verified_requires_approved` prevents marking unapproved brands as verified.
* Confirms all 4 Supabase Storage buckets (`brand-logos`, `brand-banners`, `product-images`, `ad-creatives`) exist with limits.

## 2. API & Auth Integration Tests (`node`)
Start the Next.js server (`npm run dev`) and run [`tests/api-integration.mjs`](../tests/api-integration.mjs):
```bash
node tests/api-integration.mjs
```

## 3. Manual End-to-End QA Checklist
1. **Registration & Login (`/auth`):** Register a `customer` and a `brand_owner`, confirm `profiles.role` in Supabase Table Editor, test login and `Logout` in header.
2. **Unauthorized Access:** While signed in as `customer`, verify `POST /api/brands`, `PATCH /api/profile` with `{ role: "admin" }`, and `GET /api/admin/overview` return `403`.
3. **Brand Registration & Uploads (`/dashboard/brand`):** Register a brand, upload a logo (`brand-logos`) and cover (`brand-banners`), and verify `approval_status = 'pending'` and `is_verified = false`.
4. **Product Creation & Favourites:** Create a product, submit for moderation, save/unsave favourites in `/brands` and `/products`, and confirm persistence in `favourites`.
5. **Admin Approvals (`/dashboard/admin`):** Promote an admin via SQL Editor, approve the brand, approve its verification request, publish its product, and approve an advertisement (`is_sponsored = true`).
