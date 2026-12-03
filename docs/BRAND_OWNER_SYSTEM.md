# BRANDORA — Brand Registration & Brand Owner System (Phase 7)

This document details the Phase 7 Brand Registration, Brand Verification Lifecycle, Brand Owner Dashboard, Product Management, Real Analytics, Subscription Enforcement, and Audit Logging implementation connected directly to the Phase 4 PostgreSQL/Supabase schema and Phase 3 Next.js App Router frontend.

---

## 1. Database Migration (`supabase/migrations/0006_brand_registration_and_audit.sql`)

Migration `0006_brand_registration_and_audit.sql` extends the existing schema without creating duplicate brand or product tables:

- **`brands` Extensions**:
  - Added `business_email`, `contact_person`, and `contact_phone`.
  - Updated the `approval_status` constraint to enforce the 6-state lifecycle: `'draft'`, `'submitted'`, `'under_review'`, `'approved'`, `'rejected'`, and `'suspended'`.
  - Updated `enforce_brand_moderation_integrity()` trigger and INSERT Row Level Security (RLS) so brand owners can create `'draft'` or `'submitted'` brands without self-approving or self-granting `is_verified = true`. Only approved brands (`approval_status = 'approved'`) are exposed publicly.
- **`brand_verification_requests` & Private Storage**:
  - Added `evidence_url` and `evidence_path` columns.
  - Created the private `verification-evidence` storage bucket (10 MB limit, allowing PDF, PNG, JPG, and WEBP uploads).
- **`subscriptions` Extensions & Provisioning**:
  - Added `product_limit` and updated plan types (`'free' | 'pro' | 'premium' | 'featured'`).
  - Added the `provision_free_subscription()` trigger to automatically provision a Free subscription upon brand creation.
- **`audit_logs` & RPC**:
  - Added the `audit_logs` table with owner-scoped read RLS and `record_audit_log()` RPC to capture sensitive brand, verification, product, and admin moderation actions.

---

## 2. Multi-Step Brand Registration (`/brands/register`)

Implemented in `src/app/brands/register/page.tsx` and protected by `src/middleware.ts`:

1. **Step 1 — Identity & Categories**: Brand name, country, category selection (loaded via `GET /api/categories`), and brand description.
2. **Step 2 — Contact & Links**: Official website URL, `businessEmail`, contact person, contact phone, and validated social links.
3. **Step 3 — Brand Assets**: Logo and cover banner upload through `POST /api/storage/upload`.
4. **Step 4 — Verification Evidence & Submission**: Optional private supporting evidence upload to the `verification-evidence` bucket, allowing the owner to save as `'draft'` or submit for review (`'submitted'`).

---

## 3. Brand Verification Lifecycle & Admin Review

- **Lifecycle States**: `draft` → `submitted` → `under_review` → `approved` / `rejected` / `suspended`.
- **Owner Submission**:
  - `POST /api/brands` creates a brand in `'draft'` or `'submitted'` state, validates URLs, `businessEmail`, `socialLinks`, and `categoryIds`, and records audit logs and notifications.
  - `PATCH /api/brands/[slug]` supports `submitForReview` to move `'draft'` or `'rejected'` brands into `'submitted'`.
  - `POST /api/brands/[slug]/verify` submits domain/ownership verification requests, persists `evidencePath`/`evidenceUrl`, logs `verification.submitted`, and dispatches an owner notification.
- **Admin Moderation**:
  - `GET /api/admin/overview` lists `submitted`, `under_review`, and `pending` brands alongside products (`currency` included).
  - `POST /api/admin/approvals` (and `/dashboard/admin` UI controls) allows admins to set brand status to `'under_review'`, `'approved'`, `'rejected'`, or `'suspended'`, recording `audit_logs` and calling `dispatchNotification()` in `src/lib/brand/serverHelpers.ts`.

---

## 4. Brand Owner Dashboard (`/dashboard/brand`)

Implemented in `src/app/dashboard/brand/page.tsx` across 8 sections:

1. **Overview**: Brand verification status banner, active subscription summary, and quick KPIs.
2. **Brand Profile**: Owner-restricted updates to descriptions, logo/banner uploads, official website, contact details, social links, and categories via `PATCH /api/brands/[slug]`.
3. **Product Management**: Create (`POST /api/products`), edit/publish/unpublish (`PATCH /api/products/[slug]`), and delete (`DELETE /api/products/[slug]`) products with image uploads (`product_images`), pricing in `USD`/`EUR`/`GBP`, official product URLs, and availability states. Publishing is blocked server-side unless the owning brand has `approval_status === 'approved'`.
4. **Analytics**: Real database metrics queried by `GET /api/brand/analytics` (`brandProfileViews`, `productViews`, `officialWebsiteClicks`, `favouriteCount`, `adImpressions`, `adClicks`) across `7d`, `30d`, `90d`, and `all` date filters, with Pro-gated daily series breakdowns and CSV export (`?format=csv`).
5. **Advertising**: Campaign visibility and promotion status tied to active brand standing.
6. **Subscriptions**: Displays current plan from `GET /api/brand/subscription`. Upgrades via `POST /api/brand/subscription` create a pending payment record via the admin client and return HTTP `202 pending_payment`; Pro features are never activated before payment confirmation.
7. **Notifications**: Displays registration, verification, moderation, subscription, and advertising updates created via `dispatchNotification()`.
8. **Account Settings**: Verification workflow status, evidence status, and owner-accessible `audit_logs` via `GET /api/brand/audit-logs`.

---

## 5. Server-Side Helpers, Validation & Security

- **`src/lib/brand/serverHelpers.ts`**:
  - `getBrandSubscription()` resolves plan tier, status, `productLimit` (10 for Free, 250 for Pro), `isProActive`, billing cycle, and period end.
  - `recordAuditLog()` logs immutable audit entries.
  - `dispatchNotification()` delivers persistent user notifications using server-only `createSupabaseAdminClient()`.
- **`src/lib/validation/schemas.ts`**: Enforces `STORAGE_BUCKET_RULES` including the `verification-evidence` bucket (10 MB max, PDF and image MIME types).
- **Access & Route Protection**:
  - `src/middleware.ts` protects `/dashboard/:path*`, `/onboarding`, and `/brands/register` for unauthenticated users when Supabase is configured.
  - API routes enforce session authentication (`401`), ownership/admin authorization (`403`), and missing-backend signaling (`503`) without falling back to synthetic metrics or client-side service-role keys.
