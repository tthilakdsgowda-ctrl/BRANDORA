# BRANDORA Phase 22: Global Advertising Network & Self-Service Ad Manager

## Overview
BRANDORA Phase 22 extends the existing advertising, analytics, payment, and admin RBAC subsystems into a multi-placement global advertising network supporting verified brand owners and standalone approved business/partner advertisers without duplicating user accounts or payment ledgers.

## Database Migrations
Apply in chronological order via Supabase SQL Editor or Supabase CLI (`supabase db push`):
1. `0001_schema.sql` through `0018_community_social.sql`
2. [`0019_global_advertising_network.sql`](file:///c:/Users/Lenovo/Desktop/BRANDORA/supabase/migrations/0019_global_advertising_network.sql):
   - Creates `advertiser_accounts` (linked to `profiles(id)`), `ad_conversion_events`, `ad_traffic_anomalies`, `ad_complaints`, and `ad_privacy_settings` (all with Row Level Security enabled).
   - Extends `ad_pricing_configs` for all 8 placements (`homepage`, `brand`, `product`, `category`, `search`, `community`, `country`, `business_network`), `pricing_model` (`flat_rate`, `cpc`, `cpm`), min budgets, duration limits, inventory caps, and country pricing overrides.
   - Extends `campaigns` & `advertisements` with `scheduled`/`pending_review` lifecycle states, `audience_targeting`, `frequency_cap_per_session`, and budget-bounded CPC/CPM spend accrual.

## Environment Variables
All advertising payments, uploads, webhooks, and analytics reuse the unified BRANDORA configuration in `.env.local` (documented in `.env.example`):
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (required for payment ledger writes & anomaly logging)
- `NEXT_PUBLIC_SITE_URL` (used for Stripe Checkout success/cancel redirects)
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` (eligible Indian/INR transactions)

## Deployment & Webhook Instructions
1. Apply database migration `0019_global_advertising_network.sql`.
2. Ensure Supabase storage buckets exist (`ad-creatives`, `brand-logos`, `verification-evidence`) from `0003_storage_buckets.sql`.
3. Configure Stripe webhook endpoint pointing to `/api/advertising/webhooks/stripe` listening for `checkout.session.completed`, `checkout.session.expired`, `payment_intent.payment_failed`, and `charge.refunded`.
4. Configure Razorpay webhook endpoint (for Indian/INR advertisers) pointing to `/api/payments/webhooks/razorpay` listening for `payment.captured`, `order.paid`, `payment.failed`, and `refund.processed`.
5. Configure initial placement prices, inventory caps, and tax rates (`tax_settings`) inside `/dashboard/admin` under **Advertising** and **Financials & Plans**.

## Security & Privacy Guarantees
- Paid placements never manipulate organic search or discovery rankings.
- Every delivered slot includes explicit `Sponsored` disclosure.
- Advertiser analytics endpoints return strictly aggregated non-PII metrics (`impressions`, `clicks`, `conversions`, `ctrPercent`, `spentCents`, `remainingBudgetCents`).
- Invalid traffic defenses filter obvious automated/bot user agents, burst rates, and hourly duplicate session fingerprints, logging bursts to `ad_traffic_anomalies`; no system guarantees 100% detection of all sophisticated automated traffic.

## Incomplete / Third-Party Requirements
Live payment processing, real webhook verification, and database CRUD require live Supabase, Stripe, and Razorpay API credentials configured in your deployment environment. Never enable mock or simulated payment confirmations in production.
