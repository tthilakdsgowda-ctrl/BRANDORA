# BRANDORA — Payment, Subscription & Revenue Management System (Phase 9)

Centralized fintech layer connecting SaaS brand subscriptions (`Free`, `Pro`, `Business`), Phase 8 advertising campaign billing, Stripe (international) & Razorpay (eligible Indian businesses), configurable tax invoices, refunds, and admin financial analytics.

---

## 1. Database Migration (`supabase/migrations/0008_fintech_payments_and_subscriptions.sql`)

- **`subscription_plans`**: Admin-configurable subscription catalog (`USD` defaults, editable in Admin Dashboard):
  - `free`: \$0/month (`10` products)
  - `pro`: \$50/month (`5000` cents) / \$480/year (`48000` cents), `250` products
  - `business`: \$100/month (`10000` cents) / \$960/year (`96000` cents), `1000` products
- **`tax_settings`**: Stores `business_name`, `business_address`, `tax_id_label`, `tax_id_value`, `tax_name`, and `default_tax_rate_bps` (basis points, 0–5000). **Obtain qualified tax guidance before enabling tax collection in production jurisdictions.**
- **`subscriptions`**: Extended with `'business'` tier, 6 lifecycle states (`pending`, `active`, `past_due`, `cancelled`, `expired`, `suspended`), `provider`, `cancel_at_period_end`, `cancelled_at`, `pending_plan`, and `last_payment_id`.
- **`payments` Immutability**: Enforces `prevent_non_admin_payment_mutation()` trigger plus RLS (`payments_select_own_or_admin`, `payments_admin_only_write`) so ordinary users cannot insert, edit, or delete transaction records. Supports `stripe`, `razorpay`, `subtotal_cents`, `tax_cents`, `idempotency_key`, and `payment_type` (`subscription`, `advertising`, `affiliate`).
- **`webhook_events`**: Primary-key deduplication table (`provider:eventId`) guaranteeing idempotent webhook execution.

---

## 2. Centralized Provider Architecture (`src/lib/payments/`)

- **Provider Routing (`src/lib/payments/providerRouter.ts`)**:
  - `selectEligibleProvider()` routes Indian businesses (`country = India` or `INR`) to **Razorpay** ([razorpay.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/lib/payments/razorpay.ts)) and international businesses (`USD`/`EUR`/`GBP`) to **Stripe** ([stripe.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/lib/payments/stripe.ts)).
  - **Unified Checkout (`POST /api/payments/checkout`)**: Computes authoritative subtotal + configured tax server-side, creates a pending `payments` ledger entry, initializes Stripe Checkout Session or Razorpay Order, and never exposes secret keys or stores card details. Returns HTTP `503` if selected provider credentials are not configured.
  - **Server Verification (`GET / POST /api/payments/verify`)**: Verifies Stripe Checkout Session status directly against Stripe API or Razorpay `razorpay_order_id|razorpay_payment_id` HMAC-SHA256 signature + gateway fetch before invoking `fulfillConfirmedPayment()`.

---

## 3. Webhooks, Refunds, Invoices & Financial Dashboard

- **Stripe Webhook (`POST /api/advertising/webhooks/stripe`)**: Verifies `Stripe-Signature` HMAC-SHA256 with 5-minute replay tolerance, claims event ID in `webhook_events`, fulfills subscriptions & campaigns idempotently, and handles `payment_failed` & `charge.refunded`.
- **Razorpay Webhook (`POST /api/payments/webhooks/razorpay`)**: Verifies `X-Razorpay-Signature` HMAC-SHA256, claims event ID in `webhook_events`, and handles `payment.captured`, `order.paid`, `payment.failed`, and `refund.processed`.
- **Refunds (`POST /api/payments/refund`, `POST /api/advertising/refund`)**: Admin-only refund execution via Stripe or Razorpay API, logs `audit_logs`, suspends/cancels upgraded subscriptions or pauses refunded campaigns, and notifies the user.
- **Invoices (`GET /api/payments/invoices/[id]`)**: Generates printable HTML or JSON invoices displaying Seller Business Name/Address/Tax ID, Customer/Brand details, Invoice Number (`INV-...`), Payment Date, Subtotal, Configurable Tax (`tax_rate_bps`), Total, Currency, Provider, and Status.
- **Admin Financial Dashboard (`GET /api/admin/financials`)**: Aggregates Total Revenue, Subscription Revenue, Advertising Revenue, Affiliate Revenue, Active Subscriptions, Successful/Failed/Pending payments, and Refunds across `daily`, `weekly`, `monthly`, `yearly`, and `all` periods.

---

## 4. Payment Provider Setup Instructions (Test / Sandbox Mode Recommended First)

### A. Environment Variables (`.env.local`)
```env
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...

# Stripe (Test keys start with pk_test_ / sk_test_)
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...

# Razorpay (Test keys start with rzp_test_)
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_...
```

### B. Webhook Endpoints to Register
- **Stripe Dashboard → Developers → Webhooks**:
  - Endpoint URL: `https://<your-domain>/api/advertising/webhooks/stripe`
  - Events: `checkout.session.completed`, `checkout.session.expired`, `payment_intent.payment_failed`, `charge.refunded`
  - Local testing: `stripe listen --forward-to localhost:3000/api/advertising/webhooks/stripe`
- **Razorpay Dashboard → Settings → Webhooks**:
  - Endpoint URL: `https://<your-domain>/api/payments/webhooks/razorpay`
  - Events: `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`

> Always verify sandbox workflows before switching to live credentials and consult qualified tax/legal counsel regarding regional GST, VAT, or sales tax rates.
