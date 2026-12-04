# BRANDORA Rewards, Loyalty & Customer Experience Documentation

> **Integrity Notice:** Loyalty balances (`customer_loyalty_accounts`, `loyalty_transactions`), saved product prices, and retention metrics are derived strictly server-side from verified PostgreSQL records. Customers can never modify point balances directly from the client. Expo mobile push tokens and dispatch logic (`https://exp.host/--/api/v2/push/send`) are implemented on the web backend; no native React Native/Expo client repository is included in this workspace.

---

## 1. BRANDORA Rewards & Immutable Points Ledger ([0017_rewards_loyalty_experience.sql](file:///c:/Users/Lenovo/Desktop/BRANDORA/supabase/migrations/0017_rewards_loyalty_experience.sql))

- **Configurable Rules (`loyalty_rules`):**
  - `profile_completion`: 20 points (requires full name, country, and >=1 shopping interest).
  - `brand_follow`: 5 points (idempotent per `userId:brandId` follow).
  - `eligible_referral`: 50 points (awarded upon admin qualification of a genuine referral).
  - `feedback_survey`: 10 points (1 rewarded discovery survey per calendar month).
  - `eligible_campaign`: 10 points (validated against active `loyalty_campaigns` windows).
- **Security & Anti-Abuse:**
  - `loyalty_transactions` uses a unique `idempotency_key` constraint preventing duplicate credits plus DB trigger `prevent_loyalty_ledger_mutation` blocking `UPDATE` / `DELETE`.
  - Customers have `SELECT`-only RLS on `customer_loyalty_accounts` and `loyalty_transactions`.

---

## 2. Brand Following, Collections & Price Alerts

- **Duplicate Prevention:** Unique indexes on `(user_id, brand_id)` and `(user_id, product_id)` prevent duplicate follows and wishlist entries in [favourites/route.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/api/favourites/route.ts).
- **Public & Private Collections:** [collections/route.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/api/customer/collections/route.ts) supports creating, renaming, toggling `is_public`, and sharing via [/collections/[slug]](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/collections/%5Bslug%5D/page.tsx) (returns `404` when private).
- **Price & Availability Alerts:** Saving a product automatically creates a `price_alert_subscriptions` watch managed via [price-alerts/route.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/api/customer/price-alerts/route.ts) and triggered cleanly by verified feed/price updates (`dispatchPriceDropAlertsForProduct`).

---

## 3. Notification Center, Preferences & Admin Governance

- **Multi-Channel & Deduplicated Alerts:** `dispatchMultiChannelNotification()` enforces `dedupe_key`, respects customer opt-outs (`brand_updates`, `price_drops`, `saved_availability`, `mobile_push`, `all_paused`), writes in-app notifications, and dispatches Expo Push messages when valid tokens exist in `push_device_tokens` ([push-token/route.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/api/rewards/push-token/route.ts)).
- **Customer & Admin Dashboards:** [CustomerRewardsPanel.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/CustomerRewardsPanel.tsx) (`Rewards & Price Alerts` tab) and [AdminLoyaltyPanel.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/AdminLoyaltyPanel.tsx) (`Loyalty & Retention` tab backed by [admin/rewards/route.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/api/admin/rewards/route.ts)).
