# BRANDORA — Affiliate Marketing & Purchase Tracking System (Phase 11)

Privacy-respecting affiliate attribution, link management, conversion verification, and commission accounting integrated cleanly into the BRANDORA platform.

---

## 1. Supported Affiliate Networks & External Partnership Status

All five networks are seeded in `supabase/migrations/0010_affiliate_marketing_system.sql` as `partnership_status = 'pending_approval'` and `is_active = false`. Database check constraint `chk_affiliate_active_requires_approval` prevents activating any network before external partnership approval:

| Network | `network_key` | Tracking Param | Credentials Required (`.env.local`) | External Status |
| --- | --- | --- | --- | --- |
| **Amazon Associates** | `amazon_associates` | `tag` (+ `ascsubtag`) | `AFFILIATE_AMAZON_ACCESS_KEY`, `AFFILIATE_AMAZON_SECRET_KEY`, `AFFILIATE_AMAZON_WEBHOOK_SECRET` | **Requires Amazon Associates Approval & PA-API 5.0** |
| **CJ Affiliate** | `cj_affiliate` | `sid` | `AFFILIATE_CJ_API_TOKEN`, `AFFILIATE_CJ_WEBHOOK_SECRET` | **Requires CJ Publisher Approval** |
| **Awin** | `awin` | `clickref` | `AFFILIATE_AWIN_API_TOKEN`, `AFFILIATE_AWIN_WEBHOOK_SECRET` | **Requires Awin Publisher & Advertiser Approval** |
| **Impact** | `impact` | `subId1` | `AFFILIATE_IMPACT_ACCOUNT_SID`, `AFFILIATE_IMPACT_AUTH_TOKEN`, `AFFILIATE_IMPACT_WEBHOOK_SECRET` | **Requires Impact Partner Approval** |
| **Cuelinks** | `cuelinks` | `subid` | `AFFILIATE_CUELINKS_API_KEY`, `AFFILIATE_CUELINKS_WEBHOOK_SECRET` | **Requires Cuelinks Publisher Approval** |

---

## 2. Database Tables (`0010_affiliate_marketing_system.sql`)

- `affiliate_networks`: Partnership status, tracking parameter name, publisher/tag ID, attribution window, and required disclosure text.
- `affiliate_merchants`: Approved merchant records linked to networks and optional BRANDORA `brands`.
- `affiliate_products`: Product ID, Brand ID, Merchant ID, product name/description/image, price/currency, destination `affiliate_url`, network-confirmed commission rate/note, availability, trending/deals flags, expiry timestamp.
- `affiliate_links`: Tracked `/r/[code]` links with destination validation and expiration handling.
- `affiliate_clicks`: Anonymous privacy-respecting click & redirect logs (`anonymous_session_id` via daily-salted SHA-256 hash; never stores raw IP or user PII).
- `affiliate_conversions`: Confirmed network-reported conversions (`pending`, `approved`, `rejected`, `reversed`, `paid`) with `unique (network_id, external_transaction_id)` duplicate transaction protection and reversal reasons.
- `affiliate_integration_logs`: Sync/webhook error tracking and admin resolution status.

---

## 3. Security, Attribution & Compliance Guarantees

- **No Click-to-Purchase Fabrication**: Clicking `/r/[code]` logs an anonymous click (`affiliate_clicks`) and redirects (`302` or `410 Gone` if expired). Purchases/commissions are created **only** via HMAC-verified network webhooks (`POST /api/affiliate/webhooks/[network]`) or authorized admin report imports (`POST /api/affiliate/conversions/import`).
- **Clear Consumer Disclosures**: `<AffiliateProductShelf />` surfaces affiliate offers cleanly across Search, Product Detail, Categories, Trending, and Deals with visible partner disclosure text and authentic merchant domain labels (`Shop on <merchantDomain>`).
- **Commission Accuracy & Reversals**: Cancelled or returned orders transition to `reversed` / `rejected`, dropping out of `netAffiliateEarningsCents`. Confirmed `'paid'` payouts sync cleanly to `payments` (`payment_type = 'affiliate'`).

---

## 4. Reporting & Affiliate Dashboard (`/dashboard/affiliate`)

Displays real database totals for clicks, reported conversions, confirmed purchases, conversion rate, pending/approved/reversed commissions, and net affiliate earnings across `7d`, `30d`, `90d`, and `all` date filters, with downloadable CSV reports for `clicks`, `conversions`, `purchases`, `commissions`, `networks`, and `merchants`.
