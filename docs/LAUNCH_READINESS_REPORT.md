# BRANDORA Production Launch-Readiness Report

**Date:** 2026-12-04  
**Scope:** Full codebase, database schema/RLS, security, SEO, payment & affiliate integrations, DevOps, and deployment readiness audit of `BRANDORA` (`c:\Users\Lenovo\Desktop\BRANDORA`).  
**Launch Decision:** **HOLD — READY FOR STAGE 1 INTERNAL STAGING AFTER LIVE RUNTIME GATES** (Do not open directly to public traffic until Critical environment, build, webhook sandbox, legal counsel sign-off, and PostgreSQL PITR backup gates below are executed.)

---

## 1. Features Inspected & Tested

Inspection and static verification covered all implemented modules across the workspace:

- **Public Discovery Web App (`src/app/`):** Homepage (`/`), Brand Directory (`/brands`, `/brands/[slug]`), Product Catalog (`/products`, `/products/[slug]`), Search (`/search`), Categories (`/categories`, `/categories/[slug]`), Country Hubs (`/countries`, `/countries/[slug]`), Discovery Collections (`/discover`), Trending (`/trending`), Deals (`/deals`), Guides (`/guides`, `/guides/[slug]`), Pricing (`/pricing`), Advertising (`/advertise`), and Legal/Trust Hub (`/legal`, `/legal/[slug]`, `/legal/report-ip`).
- **Customer System:** Email/password & Google OAuth (`/api/auth/*`), suspended/deleted account login block, unfamiliar device alerts (`security_login_events`), optional TOTP MFA (`/api/auth/mfa`), Favorites, Collections, Recently Viewed, Recommendations, Notifications, Data Export (`/api/customer/export`), Account Deletion (`/api/customer/account`), and Avatar Upload (`/api/customer/avatar`).
- **Brand Owner & Verification System:** Onboarding, brand profile management, product submission/editing, verification document upload (`/api/storage/upload`), 365-day verification expiry & re-review triggers, and Brand Analytics.
- **Advertising & Payments:** Homepage banners, featured placements, sponsored slots (`SPONSORED` badges), server-verified Stripe Checkout Sessions (`/api/advertising/checkout`, `/api/payments/checkout`), Razorpay Indian Order/Signature flows (`/api/payments/verify`, `/api/payments/webhooks/razorpay`), Stripe Webhooks (`/api/advertising/webhooks/stripe`), Refunds (`/api/payments/refund`, `/api/advertising/refund`), and Invoices/Receipts.
- **Affiliate Tracking System:** Adapter registry (`amazon_associates`, `cj_affiliate`, `awin`, `impact`, `cuelinks` gated behind `partnership_status === 'approved'`), affiliate links, tracked redirect gateway (`/r/[code]`), S2S signed webhooks (`/api/affiliate/webhooks/[network]`), CSV import, and affiliate console.
- **Admin Control Center:** RBAC permissions (`requireAdminPermission`), Brand/Customer/Product/Campaign moderation, Financial/Tax configuration, CSV exports, Immutable Audit Logs, Legal Document Versioning (`/api/legal`), Live Fraud Signals (`/api/admin/security`), Security Incidents, and IP Complaints (`/api/trust/complaints`).
- **Mobile App Scope Check:** Verified workspace root — **no React Native / Expo project directory exists in this repository.** The web application is responsive in mobile browsers, while a native Expo app has not yet been built or included here.

---

## 2. Tests Executed & Passed

Because `node`, `npm`, `npx`, and `psql` are not installed on this workstation (and `.env.local` has no live Supabase/Stripe/Razorpay secrets), **automated static and code-level verification** ran via Python (`run_launch_verification.py`):

- **Executed & Passed (`Command exited with code 0`):**
  - **App Router & Internal Link Integrity:** `29` pages + `76` API routes inspected; **0 broken internal links**.
  - **SEO Metadata Coverage:** All `29/29` pages resolve explicit page-level or ancestor-layout `metadata` (including `noindex` on `/dashboard/*`, `/auth/*`, `/onboarding`, and `/brands/register`).
  - **PostgreSQL Migration & RLS Audit:** Across `12` SQL migrations (`0001` through `0012`), `43/43` tables have `ENABLE ROW LEVEL SECURITY` enabled (`60` indexes, `84` foreign-key references).
  - **Client Secret & XSS Audit:** Zero client (`"use client"`) references to `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `RAZORPAY_KEY_SECRET`, `@/lib/supabase/admin`, `@/lib/admin/rbac`, or `dangerouslySetInnerHTML`.
  - **Production Copy Audit:** Zero remaining `"Phase 4"` or `"Sample frontend release"` UI strings across `src/app/` and `src/components/`.
  - **Upload, Privacy & Abuse Controls Verified in Code:** Magic-byte binary signature checks (`validateUploadedFileSignature`), daily salted analytics hashing (`dailySalt`), public endpoint rate limiting (`checkPublicRateLimit`), persisted `/api/newsletter`, `/api/health`, `src/app/global-error.tsx`, and `.github/workflows/ci.yml`.

---

## 3. Tests Not Executed (Blocked by Missing Workstation Toolchain & Live Credentials)

The following suites **exist in the repository** (`tests/*.test.mjs`, `tests/rls_and_schema.sql`) or are **runtime gates**, and **must NOT be marked passed until executed in a Node.js 22 + Supabase staging environment**:

- `npm ci && npm run typecheck && npm run lint && npm run build` — **Not executed** (`node`/`npm` missing on local machine).
- `node --test tests/*.test.mjs` (`9` JS test suites: admin, advertising, affiliate, brand-owner, customer, discovery, payment-subscription, seo, trust-security) — **Not executed** (`node` missing on local machine).
- Live PostgreSQL execution of `supabase/migrations/0001..0012*.sql` + `tests/rls_and_schema.sql` — **Not executed** (`psql` & live Supabase instance unavailable here).
- Real Chrome/Safari/Firefox/Edge cross-device responsive visual testing & real Core Web Vitals (LCP, INP, CLS) measurement — **Not executed** (no headless/real browser benchmark run; no performance scores invented).
- Live Stripe Test Mode & Razorpay Test Mode checkout/webhook/refund transactions — **Not executed** (no live sandbox API keys configured locally).

---

## 4. Real Bugs & Gaps Fixed During Audit

1. **Stale Prototype UI Copy Across Production Routes (`Medium` -> Resolved):** Replaced leftover `"Phase 4 Preview"` and `"Sample frontend release"` text in `Header.tsx`, `Footer.tsx`, `DashboardShell.tsx`, `NewsletterForm.tsx`, and `src/app/page.tsx`.
2. **Non-Persisted Newsletter Form (`Medium` -> Resolved):** Added `supabase/migrations/0012_launch_readiness.sql` (`newsletter_subscribers` with RLS) and `POST /api/newsletter`, and wired `NewsletterForm.tsx` to persist opt-in signups.
3. **Raw Server Error Message Exposure (`Medium` -> Resolved):** Updated `src/app/error.tsx` to display user-safe error recovery text + `error.digest` instead of raw `error.message`, and added `src/app/global-error.tsx`.
4. **Upload MIME Spoofing & Stored-SVG XSS Risk (`High` -> Resolved):** Added `validateUploadedFileSignature()` in `src/lib/validation/schemas.ts` (verifying PNG, JPEG, WebP, PDF magic bytes and rejecting `<script>`, `<foreignObject>`, `on*=`, `javascript:` in `image/svg+xml`) and enforced it in `/api/storage/upload` and `/api/customer/avatar`.
5. **Unthrottled Public Endpoints & Missing Daily Salt (`Medium` -> Resolved):** Added `checkPublicRateLimit()` to `/api/analytics/track`, `/api/auth/resend-verification`, `/api/discovery/assistant`, and `/api/newsletter`, plus daily UTC salt rotation to analytics session fingerprints.
6. **Missing Page Metadata & Health/CI Automation (`Medium` -> Resolved):** Added SEO `metadata` to `/deals`, `/discover`, `/trending`, `/brands`, `/products`, `/categories`, `/pricing`, `/advertise`, `/legal/report-ip`; added `noindex` layouts to `/onboarding`, `/brands/register`, `/auth/reset-password`; created `GET /api/health` and `.github/workflows/ci.yml`.

---

## 5. Issue Classification Summary (Remaining & Structural)

| Severity | Item | Status | Impact |
| --- | --- | --- | --- |
| **Critical** | Production build, TypeScript check & `tests/*.test.mjs` unexecuted locally | Open (CI / Dev machine required) | Cannot ship without green build + test run |
| **Critical** | Live Supabase migrations (`0001..0012`), Stripe/Razorpay test webhooks, & RLS tests unexecuted | Open (Staging keys required) | Financial & database runtime correctness unverified live |
| **Critical** | Legal documents seeded as `draft_pending_legal_review` | Open (Human Legal Counsel) | Terms, Privacy, Refund, Cookie & Advertising policies require counsel review before sign-off |
| **High** | React Native / Expo mobile codebase not present in workspace | Open (Scope / Separate Repo) | Mobile web works responsively; native iOS/Android Expo binaries do not exist here |
| **High** | In-memory public rate limiter resets across serverless cold starts/instances | Mitigated (`checkPublicRateLimit`) | Recommend backing with Upstash Redis / Vercel WAF in production for multi-region scale |
| **Medium** | Visual responsive check & real Core Web Vitals (`<img>` brand/avatar logos vs `next/image`) | Open (Browser QA) | Header/Footer/cards inspected statically; `next/image` migration optional for external brand assets |
| **Low** | Sample catalog fallback (`src/data/catalog.ts`) active when Supabase env is empty | By Design | Ensure real production `SUPABASE_*` env vars and approved brands are loaded before public launch |

---

## 6. Security Audit Summary
- **RLS Coverage:** 43/43 tables enforce RLS; Admin routes guard mutations with `requireAdminPermission()` and append-only `admin_audit_logs`.
- **Secrets & PCI Safety:** Zero `SUPABASE_SERVICE_ROLE_KEY`, Stripe, or Razorpay secret exposure in client components; zero card/CVC storage (hosted Stripe Checkout & Razorpay Orders only); webhooks verify HMAC/Stripe signatures with `timingSafeEqual`.
- **Headers & TLS:** `middleware.ts` applies HTTP->HTTPS redirect (`308`) in production alongside `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
- **GA4 Consent & Injection Guard:** `GoogleAnalytics.tsx` loads GA4 only after explicit user opt-in consent and validates `NEXT_PUBLIC_GA_MEASUREMENT_ID` format (`G-*` / `GT-*`).

---

## 7. Performance & SEO Status
- **Performance:** `next.config.ts` enables gzip/brotli compression (`compress: true`), AVIF/WebP image negotiation, disabled `X-Powered-By`, and 1-year immutable caching for `/logos/*`. `0012_launch_readiness.sql` adds partial indexes on approved `brands` and `products`. Real LCP/INP/CLS scores remain unmeasured until Lighthouse / Chrome UX runs against staging.
- **SEO & Analytics:** Complete root + per-route canonicals, Open Graph, Twitter cards, JSON-LD (`Organization`, `WebSite`, `Product`, `BreadcrumbList`), dynamic `/sitemap.xml` (filtered against thin/unindexed pages), `/robots.txt` disallowing `/api/`, `/dashboard/`, `/auth/`, `/onboarding`, `/brands/register`, `/r/`, `/search?*`, and consent-gated GA4 + privacy-safe internal event tracking.

---

## 8. Payment & Affiliate Integration Status
- **Stripe & Razorpay:** Server-side checkout creation, signature verification, webhook reconciliation, and refund routes exist and never trust client confirmation alone. Both require live sandbox (`sk_test_`, `rzp_test_`, webhook secrets) execution before flipping to production (`sk_live_`, `rzp_live_`) after merchant KYC approval and GST/tax configuration in Admin -> Financials.
- **Affiliate Networks:** All 5 adapters default to unapproved/inactive until partnership approval credentials (`AFFILIATE_*`) are supplied in production env and toggled active in `/dashboard/affiliate`.

---

## 9. Backup, Recovery & Monitoring Status
- **Uptime Endpoint:** `GET /api/health` is ready for UptimeRobot / BetterStack / Vercel checks.
- **Error Handling:** `src/app/error.tsx` + `src/app/global-error.tsx` catch unhandled errors with digest IDs. Connect Sentry (`@sentry/nextjs`) if centralized stack alerting is required prior to Stage 3.
- **Database Backups (Requires Cloud Dashboard Action):** Enable Supabase **Daily Automated Backups** and **Point-in-Time Recovery (PITR)** on the production Supabase project, and perform a test restore to a staging branch before Stage 2.

---

## 10. Staged Launch Plan

1. **Stage 1 — Internal Staging Testing:**
   - Provision `.env` on Vercel Preview + dedicated staging Supabase project.
   - Apply `0001..0012` migrations (exclude `seed.sql` from production; optionally load in staging only).
   - Run CI (`typecheck`, `lint`, `node --test tests/*.test.mjs`, `build`), verify Playwright/mobile Chrome/Safari/Edge layouts, measure Lighthouse/Core Web Vitals, and execute Stripe/Razorpay test transactions + webhook replays.
2. **Stage 2 — Closed Beta (Invited Brands & Testers):**
   - Invite 5–10 real brands and 20–50 testers on production domain behind clean verified brand onboarding.
   - Verify real brand verification uploads, 2FA enrollment, suspicious-login alerts, affiliate click redirects (`/r/[code]`), and admin moderation workflows.
   - Monitor `/api/health`, error rates, webhook delivery logs, and user feedback; fix all `Critical`/`High` defects.
3. **Stage 3 — Public Launch:**
   - Complete qualified legal counsel sign-off on all 10 `/legal/*` policies and set `counselReviewed: true` in Admin -> Trust, Legal & Security.
   - Verify DNS + TLS SSL + custom domain `NEXT_PUBLIC_SITE_URL`, submit `/sitemap.xml` to Google Search Console, verify PITR backups + uptime alerts, and announce public launch.

---

## 11. Deployment Instructions

```bash
# 1. Install dependencies & validate build locally or in CI
npm ci
npm run typecheck
npm run lint
node --test tests/*.test.mjs
npm run build

# 2. Apply Supabase SQL migrations (0001 through 0012) to staging/production
# Via Supabase CLI:
supabase db push
# Verify RLS test assertions in tests/rls_and_schema.sql against staging DB

# 3. Configure Environment Variables (Vercel / Host Dashboard)
# Populate every key listed in .env.example:
# - NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
# - NEXT_PUBLIC_SITE_URL (canonical HTTPS production domain)
# - STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
# - RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, NEXT_PUBLIC_RAZORPAY_KEY_ID
# - NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION, NEXT_PUBLIC_GA_MEASUREMENT_ID

# 4. Post-deploy smoke checks
curl -sSf https://<your-domain>/api/health
curl -sSf https://<your-domain>/robots.txt
curl -sSf https://<your-domain>/sitemap.xml
```

---

## 12. Final Launch Recommendation

**Recommendation: HOLD PUBLIC LAUNCH — PROCEED TO STAGE 1 STAGING VERIFICATION.**  
Architecture, RBAC, RLS coverage (`43/43` tables), fraud/legal controls, security headers, and public SEO routing are structurally complete, and all code-level defects discovered during this inspection have been fixed. Public launch must wait until:
1. Automated Node.js build, `tsc`, and all `9` test suites run and pass in CI/staging,
2. Live Supabase migrations, PITR backups, and Stripe/Razorpay sandbox webhooks are executed end-to-end,
3. Cross-browser mobile/desktop QA and real Core Web Vitals are measured on staging, and
4. Qualified legal counsel reviews and approves the 10 draft policies in `/legal`.
