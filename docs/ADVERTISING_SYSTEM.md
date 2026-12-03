# BRANDORA — Advertising & Promotion System (Phase 8)

Complete self-serve advertising platform, Stripe payment integration, campaign moderation lifecycle, isolated `SPONSORED` display placements, and deduplicated CTR analytics integrated into BRANDORA.

---

## 1. Database Architecture (`supabase/migrations/0007_advertising_and_payments.sql`)

Extends Phase 4 schema tables cleanly:

- **`ad_pricing_configs`**: Admin-configurable pricing & default placement targets for all 6 formats (`USD` initial rates, supporting `EUR` / `GBP` currency expansion):
  - `homepage_banner`: \$150/month (`15000` cents, `homepage`)
  - `featured_brand`: \$100/month (`10000` cents, `brand`)
  - `sponsored_product`: \$30/month (`3000` cents, `product`)
  - `category_ad`: \$75/month (`7500` cents, `category`)
  - `sponsored_search`: \$75/month (`7500` cents, `search`)
  - `custom_campaign`: Starting at \$250 (`25000` cents, `homepage`)
- **`campaigns` Lifecycle & Payment Guards**:
  - Supports `'draft'`, `'pending_payment'`, `'payment_confirmed'`, `'under_review'`, `'approved'`, `'active'`, `'paused'`, `'rejected'`, and `'completed'`.
  - Database trigger `enforce_campaign_activation_guard()` blocks `campaign_status = 'active'` unless BOTH `approval_status = 'approved'` AND `payment_status = 'confirmed'`.
- **`advertisements`**: Public `SELECT` RLS policy permits visibility ONLY when `approval_status = 'approved'`, `is_sponsored = true`, `is_paused = false`, and the parent campaign is approved, payment-confirmed, active, and within `[start_date, end_date]`.
- **`payments`**: Tracks Stripe checkout session IDs (`provider_checkout_id`), `provider_payment_intent_id`, `invoice_number` (`INV-...`), `refunded_amount_cents`, `refund_reason`, `paid_at`, and `refunded_at`.
- **Anti-Fraud Telemetry**: `record_impression_event()` verifies the ad and campaign are live/paid/approved before inserting hourly-deduplicated rows (`uq_impressions_dedup`).

---

## 2. Campaign Creation, Stripe Payments, Webhooks & Refunds

- **Server-Side Pricing (`src/lib/advertising/config.ts`)**: Client-submitted prices are never trusted; `POST /api/campaigns` computes duration and billing totals directly from `ad_pricing_configs`.
- **Stripe Checkout (`src/app/api/advertising/checkout/route.ts`, `src/lib/payments/stripe.ts`)**:
  - Uses `STRIPE_SECRET_KEY` via Stripe REST API v1. No card details ever touch BRANDORA servers.
  - Strictly **never simulates payment**: returns HTTP `503` if `STRIPE_SECRET_KEY` is unconfigured.
- **Webhook Verification (`src/app/api/advertising/webhooks/stripe/route.ts`)**:
  - Verifies `Stripe-Signature` HMAC-SHA256 (`verifyStripeWebhookSignature()`) with 5-minute replay tolerance using timing-safe comparison.
  - `checkout.session.completed` confirms `payments`, moves unpaid `campaigns` into `'under_review'` (or `'active'` only if moderation already approved), records `audit_logs`, and notifies the advertiser.
  - Also supports `GET /api/advertising/checkout/verify?session_id=...` for server-side post-redirect lookup directly against Stripe.
- **Refunds & Receipts**:
  - `POST /api/advertising/refund` (Admin-only) triggers Stripe Refunds API, sets `payments.status = 'refunded'`, pauses the campaign, disables ad delivery (`is_paused = true`), logs `audit_logs`, and notifies the advertiser.
  - `GET /api/advertising/payments/[id]/receipt` serves printable HTML invoices (`INV-...`) or JSON (`?format=json`).

---

## 3. Isolated Advertisement Display & Analytics

- **Reusable Slot (`src/components/SponsoredAdSlot.tsx`)**:
  - Integrated into Homepage (`src/app/page.tsx`), Search (`src/app/search/page.tsx`), Categories (`src/app/categories/page.tsx`), Brands (`src/app/brands/page.tsx`), and Products (`src/app/products/page.tsx`).
  - Always renders a visible `SPONSORED` badge in visually distinct gold-bordered containers and never influences organic discovery or search rankings.
- **Tracking & Analytics (`POST /api/analytics/track`, `GET /api/advertising/analytics`)**:
  - Filters automated/bot User-Agents (`BOT_UA_PATTERN`) and deduplicates impressions & clicks per hour via `(session_fingerprint, advertisement_id, dedup_bucket)`.
  - Computes real CTR strictly as `(Clicks / Impressions) × 100` alongside placement breakdowns, daily time series, campaign duration, and net spend.

---

## 4. Dashboards & Advertising Policies

- **Advertiser Console (`/dashboard/advertising`)**: Overview KPIs, Campaigns Manager (Create, Edit, Pause, Resume, Renew, Pay), Live Sponsored Preview, Analytics charts/breakdowns, Payment History & Invoices, and Advertising Policies.
- **Admin Governance (`/dashboard/admin`)**: Campaign & Ad moderation (Review, Approve, Pause, Reject with mandatory policy reason), live Ad Pricing & Placement editor (`PATCH /api/advertising/pricing`), Revenue & Per-Campaign CTR reports, and Stripe Refund issuance.
- **Advertising Policies (`ADVERTISING_POLICIES`)**: Explicit rejection rules for fraudulent ads, misleading claims, malicious websites, prohibited products/services, and copyright-infringing creatives.
