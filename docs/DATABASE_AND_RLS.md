# BRANDORA — Database Architecture & RLS Policy Documentation

## 1. Tables Overview (16 Core Tables)

All tables live in `public`, use UUID primary keys, enforce `created_at` / `updated_at` timestamps via `set_updated_at()`, and include foreign-key cascades and performance indexes in [`0001_schema.sql`](../supabase/migrations/0001_schema.sql).

| Table | Purpose | Key Constraints |
| :--- | :--- | :--- |
| `profiles` | 1:1 user metadata & role (`customer`, `brand_owner`, `admin`) | `trg_profiles_prevent_role_escalation` blocks self-promotion |
| `categories` | Global discovery sectors | Unique `slug` and `name` |
| `brands` | Brand directory records | `chk_verified_requires_approved` + `enforce_brand_moderation_integrity()` |
| `brand_categories` | Brand-to-category join table | Composite PK `(brand_id, category_id)` |
| `products` | Product catalog items | `price_cents >= 0`, valid store URL, listing status check |
| `product_images` | Product media stored in Supabase Storage | Cascade delete with `products` |
| `favourites` | Saved brands OR products per user | `chk_favourite_xor` + partial unique indexes |
| `campaigns` | Advertiser campaigns | `end_date > start_date`, `budget_cents >= 10000` |
| `advertisements` | Sponsored placements | `check (is_sponsored = true)` enforced at DB level |
| `subscriptions` | Brand plan tiers (`free`, `premium`, `featured`) | `billing_cycle` & `status` checks |
| `payments` | Financial ledger | `amount_cents > 0`; immutable to non-admins |
| `clicks` | Deduplicated click telemetry | Unique hourly `dedup_bucket` + `session_fingerprint` indexes |
| `impressions` | Deduplicated ad impression telemetry | Unique hourly `(session_fingerprint, advertisement_id, dedup_bucket)` |
| `reviews` | Customer product reviews | `rating between 1 and 5`, unique `(user_id, product_id)` |
| `notifications` | User & admin inbox alerts | Indexed by `(user_id, is_read)` |
| `brand_verification_requests` | Verification submissions & audit trail | Links `brand_id`, `requested_by`, `reviewed_by` |

## 2. Row Level Security (RLS) Matrix

Implemented in [`0002_rls_policies.sql`](../supabase/migrations/0002_rls_policies.sql) using `SECURITY DEFINER` helpers (`is_admin()`, `is_brand_owner_role()`, `owns_brand()`):

* **Public / Anonymous:** Read-only access to `categories`, `brands` (`approval_status = 'approved'`), `products` (`listing_status = 'published'` AND parent brand approved), `product_images`, `advertisements` (`approval_status = 'approved'` AND active campaign window), and `reviews` (`status = 'published'`).
* **Customer (`customer`):** Reads/updates own `profiles` row (cannot change `role`), manages own `favourites`, manages own `reviews`, reads own `notifications` and `payments`.
* **Brand Owner (`brand_owner`):** Everything Customer can do, plus creates/updates/deletes own `brands`, `brand_categories`, `products`, `product_images`, `campaigns`, `advertisements`, and `brand_verification_requests`. Cannot mark own brand `approved` or `is_verified = true`.
* **Admin (`admin`):** Full moderation rights across approvals, verifications, products, advertisements, users, and payments.
* **Payments Lock:** Ordinary users (`customer` / `brand_owner`) have **zero** `INSERT`, `UPDATE`, or `DELETE` RLS policies on `payments`.

## 3. Storage Buckets & Validation

Configured in [`0003_storage_buckets.sql`](../supabase/migrations/0003_storage_buckets.sql):
* `brand-logos`: max 2 MB (`svg`, `png`, `jpeg`, `webp`)
* `brand-banners`: max 5 MB (`png`, `jpeg`, `webp`)
* `product-images`: max 5 MB (`png`, `jpeg`, `webp`)
* `ad-creatives`: max 5 MB (`png`, `jpeg`, `webp`)
Uploads are scoped to `<brand_id>/<filename>` and verified via `owns_brand((storage.foldername(name))[1]::uuid)`.
