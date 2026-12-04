# BRANDORA — Admin Control Center (Phase 10)

Centralized, role-based administration platform connecting directly to existing BRANDORA authentication, brands, customers, products, advertising campaigns, Stripe/Razorpay transactions, subscriptions, content management, CSV exports, and audit logs.

---

## 1. Admin Role Matrix (`src/lib/admin/rbac.ts` & `0009_admin_control_center.sql`)

All permissions are enforced **server-side** via `requireAdminPermission()` querying `profiles.role`, `profiles.admin_role`, and `profiles.account_status` directly in PostgreSQL (and mirrored by RLS helpers `public.is_admin()` and `public.has_admin_tier()`):

| Role (`admin_role`) | Allowed Operations | Explicitly Denied (`403`) |
| --- | --- | --- |
| **`super_admin`** | Complete platform control including assigning/revoking admin sub-roles (`roles.manage`) | Cannot self-demote via API |
| **`admin`** | Brands, verifications, customers, products, ads, content/categories, operational & financial views, audit logs | `roles.manage` |
| **`moderator`** | Brands, verifications, product moderation, campaign/ad moderation, operational CSV exports, audit logs | Financial dashboard, refunds, pricing/plan changes, customer suspension, role management |
| **`finance_admin`** | Financials overview, Stripe/Razorpay refunds, subscription plan & tax config, ad pricing, financial CSV reports, audit logs | Brand approval, verification approval, product moderation, customer suspension, role management |
| **`support_admin`** | Customer search (masked email PII), suspend/restore/deletion requests, customer reports resolution, customer CSV, audit logs | Financials, refunds, brand approval, product moderation, role management |

Legacy `role = 'admin'` accounts with `admin_role = NULL` default to `super_admin` access cleanly.

---

## 2. Control Center Modules & API Endpoints

- **Overview (`/api/admin/overview`)**: Real database telemetry for customers, total/verified/pending brands, products, active ads, active subscriptions, recorded revenue (hidden unless `financials.read`), and daily chart series across `7d`, `30d`, `90d`, and `all`.
- **Brand Management (`/api/admin/brands`)**: Search, status filtering, pagination, verification approval/rejection, suspension, restoration, joined subscription status, and brand activity history.
- **Customer Management (`/api/admin/customers`)**: Search, status filtering, pagination, masked email display, suspension/restoration, account deletion request processing, and `moderation_reports` review.
- **Product Moderation (`/api/admin/products`)**: Search, status filtering, duplicate-title flagging (`isPotentialDuplicate`), approve/reject/remove, and reported products resolution.
- **Advertising & Financials (`/api/admin/approvals`, `/api/admin/financials`, `/api/payments/refund`, `/api/advertising/pricing`, `/api/subscriptions/plans`)**: Full campaign moderation (`SPONSORED` separation enforced), revenue filters (`daily`, `weekly`, `monthly`, `yearly`, `all`), plan & tax settings, and provider refunds.
- **Content & Categories (`/api/admin/content`)**: Categories & subcategories (`parent_id`), homepage banners, countries, featured/trending brand & product toggles, collections, and editorial items (`platform_content`).
- **CSV Reporting (`/api/admin/reports/export`)**: Downloadable CSV reports (`customers`, `brands`, `verifications`, `products`, `advertisements`, `payments`, `subscriptions`, `revenue`, `affiliate`) with date filtering, formula-injection sanitization, PII masking, rate limiting, and audit logging.
- **Admin Roles (`/api/admin/roles`) & Activity Log (`/api/admin/audit-logs`)**: Super Admin role assignment plus full `audit_logs` diff inspection (`previous_value`, `new_value`, `reason`, `actor_id`, timestamp).

---

## 3. Setup Instructions

1. Push all migrations through `0009_admin_control_center.sql`:
   ```powershell
   supabase db push
   ```
2. Promote your first **Super Admin** directly in Supabase SQL Editor (cannot be done via public signup):
   ```sql
   update public.profiles
   set role = 'admin', admin_role = 'super_admin', account_status = 'active'
   where email = 'your-admin-email@example.com';
   ```
3. Visit `/dashboard/admin` while signed in.

---

## 4. Known Unfinished / External Dependencies
- Live scheduled cron jobs for automatic subscription expiration notifications are not bundled as background daemons here (`getBrandSubscription()` evaluates expiry dynamically on read, and admins can manage `past_due`/`expired`/`suspended` states directly).
- End-to-end execution of `tests/admin-control-center.test.mjs` requires a running Next.js server with Node.js and a configured Supabase project.
