# BRANDORA Global Affiliate Commerce Documentation

## Overview
BRANDORA Global Affiliate Commerce integrates external partner networks (**Amazon Associates**, **CJ Affiliate**, **Awin**, **Impact**, **Rakuten Advertising**, **Cuelinks**, and **Custom Approved Partners**) with BRANDORA's product catalog, brand records, privacy-conscious click redirect router (`/r/[code]`), conversion reconciliation, and Admin Finance reporting.

BRANDORA does **not** process third-party retailer checkout, fabricate conversions, or unilaterally mark pending partner commissions as confirmed earnings.

## Database Migrations
Apply in chronological order:
1. [`0010_affiliate_marketing_system.sql`](file:///c:/Users/Lenovo/Desktop/BRANDORA/supabase/migrations/0010_affiliate_marketing_system.sql)
2. [`0020_global_affiliate_commerce.sql`](file:///c:/Users/Lenovo/Desktop/BRANDORA/supabase/migrations/0020_global_affiliate_commerce.sql) — Adds Rakuten Advertising + `custom_partner`, extended merchant fields (`website_url`, `country`, `supported_currencies`, `commission_type`, `fixed_commission_cents`), link health status (`link_health_status`), valid/bot/duplicate/country click columns, `adjusted` & `cancelled` conversion states, FX USD equivalents, and `affiliate_privacy_settings` (RLS enabled on all tables).

## Supported Networks, Credentials & Limitations
Every network operates under different technical protocols (`capabilities` JSONB):
- **Amazon Associates (`amazon_associates`)**
  - Tracking param: `tag` + `ascsubtag` (24-hour standard session window).
  - Required env vars: `AFFILIATE_AMAZON_ACCESS_KEY`, `AFFILIATE_AMAZON_SECRET_KEY`, `AFFILIATE_AMAZON_WEBHOOK_SECRET`.
  - Limitation: Amazon does not provide real-time conversion push webhooks; relies on Associates report exports / PA-API 5.0 product checks.
- **CJ Affiliate (`cj_affiliate`)**
  - Tracking param: `sid`
  - Required env vars: `AFFILIATE_CJ_API_TOKEN`, `AFFILIATE_CJ_WEBHOOK_SECRET`.
  - Limitation: Commission Detail reporting relies on GraphQL/scheduled report imports rather than push webhooks.
- **Awin (`awin`)**
  - Tracking param: `clickref`
  - Required env vars: `AFFILIATE_AWIN_API_TOKEN`, `AFFILIATE_AWIN_WEBHOOK_SECRET`.
  - Supports Publisher Transaction API, S2S postbacks, and signed webhooks (`/api/affiliate/webhooks/awin`).
- **Impact (`impact`)**
  - Tracking param: `subId1`
  - Required env vars: `AFFILIATE_IMPACT_ACCOUNT_SID`, `AFFILIATE_IMPACT_AUTH_TOKEN`, `AFFILIATE_IMPACT_WEBHOOK_SECRET`.
  - Supports signed webhooks/postbacks (`/api/affiliate/webhooks/impact`) and Actions API.
- **Rakuten Advertising (`rakuten_advertising`)**
  - Tracking param: `u1`
  - Required env vars: `AFFILIATE_RAKUTEN_API_TOKEN`, `AFFILIATE_RAKUTEN_WEBHOOK_SECRET`.
  - Supports signed webhooks/postbacks (`/api/affiliate/webhooks/rakuten_advertising`) and Transaction Reporting API.
- **Cuelinks (`cuelinks`) & Custom Partners (`custom_partner`)**
  - Tracking param: `subid`
  - Required env vars: `AFFILIATE_CUELINKS_API_KEY`, `AFFILIATE_CUELINKS_WEBHOOK_SECRET`, `AFFILIATE_CUSTOM_WEBHOOK_SECRET`.

## Security & Privacy Controls
- **Open Redirect Prevention**: Destination URLs must pass `isValidAdDestinationUrl()` (public HTTP/HTTPS domains only; rejects `localhost`, private IP ranges, and non-HTTP schemes).
- **Click Quality & Deduplication**: `/r/[code]` rate-limits requests, flags suspected bots (`is_bot_suspected`), prevents duplicate valid-click inflation inside the same UTC hour (`is_duplicate`), records 2-letter country headers (`country_code`), and stores only daily salted session hashes (`anonymous_session_id`).
- **Customer Opt-Out**: `POST /api/affiliate/privacy` sets `brandora_aff_optout=1` cookie so customers can opt out of session attribution while still visiting participating merchant links cleanly.
- **Secret Isolation**: All affiliate API tokens and webhook secrets live strictly server-side in `.env.local` and never appear in client components.
