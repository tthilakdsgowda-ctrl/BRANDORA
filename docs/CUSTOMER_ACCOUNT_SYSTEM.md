# BRANDORA — Customer Account & Personalization System

## 1. Authentication Flows (Supabase Auth)
* **Customer Registration & Email Verification:** [`POST /api/auth/register`](../src/app/api/auth/register/route.ts) registers with `requested_role = 'customer'`, sends a verification email pointing to [`/auth/callback`](../src/app/auth/callback/route.ts), and supports resending via [`POST /api/auth/resend-verification`](../src/app/api/auth/resend-verification/route.ts).
* **Google OAuth Login:** [`POST /api/auth/oauth/google`](../src/app/api/auth/oauth/google/route.ts) initializes Supabase Google OAuth PKCE redirect to `/auth/callback?next=/dashboard/customer`. *(Requires enabling the Google provider in Supabase Dashboard → Authentication → Providers.)*
* **Password Recovery & Reset:** [`POST /api/auth/recover`](../src/app/api/auth/recover/route.ts) sends reset links to [`/auth/reset-password`](../src/app/auth/reset-password/page.tsx), which updates the password via [`POST /api/auth/update-password`](../src/app/api/auth/update-password/route.ts).
* **Protected Routes & Session Persistence:** [`src/middleware.ts`](../src/middleware.ts) refreshes HTTP-only Supabase cookies and redirects unauthenticated users away from `/dashboard/*` and `/onboarding` when Supabase is configured.

## 2. Database & Storage Extensions ([`0005_customer_account_system.sql`](../supabase/migrations/0005_customer_account_system.sql))
* **`profiles`:** Extended with `country`, `preferred_language`, `interests`, `onboarding_completed`, `notification_preferences`, and `privacy_consent`.
* **`collections` & `collection_items`:** User-owned custom collections with strict `auth.uid() = user_id` RLS and XOR constraint ensuring each item references either a brand or a product.
* **`recently_viewed`:** Deduplicated per user + brand/product (`upsert`), respecting `privacy_consent.recently_viewed`, and clearable anytime via [`DELETE /api/customer/recently-viewed`](../src/app/api/customer/recently-viewed/route.ts).
* **`avatars` Storage Bucket:** 2 MB limit (`png`, `jpeg`, `webp`), scoped to `<auth.uid()>/` folders via RLS.

## 3. Privacy, Data Export & Account Deletion
* **Data Export:** [`GET /api/customer/export`](../src/app/api/customer/export/route.ts) downloads a JSON archive of the authenticated user's profile, favourites, collections, recently viewed history, reviews, and notifications.
* **Account Deletion:** [`DELETE /api/customer/account`](../src/app/api/customer/account/route.ts) requires explicit `"DELETE"` confirmation and removes the user via the server-only `SUPABASE_SERVICE_ROLE_KEY` admin client, cascading across all user tables.
