# BRANDORA Growth, Referral, Partnership & International Marketing Guide

> **Data Integrity Standard:** All growth dashboards, referral counters, UTM campaign metrics, and experiment conversion rates report strictly from real PostgreSQL records. Zero traffic, registration, partnership, or conversion figures are fabricated.

---

## 1. Growth & Marketing Dashboard (`/dashboard/admin` -> *Growth & Marketing*)

Backed by `GET /api/growth/analytics`, the Growth Console displays:

- **Core Growth KPIs:** Website visitors (daily-salted deduplicated fingerprints), Customer registrations, Brand registrations, Verified brands, Product views, Outbound official-store clicks, Advertising enquiries, Paid advertisers, Qualified referral conversions, Partnership applications, and Active consented newsletter subscribers.
- **Campaign & Channel Attribution:** Aggregates UTM parameters (`utm_source`, `utm_medium`, `utm_campaign`) recorded via `POST /api/growth/analytics` (`<GrowthAttributionBeacon />`).
- **Country Breakdown:** Combines registered brand countries with tracked regional landing traffic.

---

## 2. Acquisition Landing Pages

- **Brand Acquisition (`/join`):** Highlights verified badge governance, Free / Pro / Business subscription tiers, moderated `SPONSORED` placements, brand analytics, `/brands/register` CTA, and an embedded `<PartnershipForm />`.
- **Customer Acquisition (`/explore/[slug]`):** Static-prerendered, SEO-indexed landing pages for:
  - `/explore/fashion-discovery`
  - `/explore/electronics-discovery`
  - `/explore/beauty-discovery`
  - `/explore/lifestyle-discovery`
  - `/explore/global-brand-discovery`

---

## 3. Referral Program (`/dashboard/referrals`, `/api/growth/referrals`)

- **Member & Brand Codes:** Authenticated users automatically receive a unique `BR-XXXXXX` referral code and shareable `/auth?ref=...` link.
- **Reward Configuration (Admin):** Administrators configure referrer credit, friend credit, maximum rewards per account, verification requirements, and program active toggle via `PATCH /api/growth/referrals`.
- **Fraud Prevention:**
  - Database constraint `referrer_id <> referred_user_id` + server check blocks self-referrals (`403`).
  - Unique `referred_user_id` constraint prevents double claims per account (`409`).
  - 24-hour device-fingerprint cap (`>= 2` claims) automatically marks abusive bursts as `rejected_fraud`.
  - Reward caps prevent excess redemptions.

---

## 4. Partnership Workflow (`/partnerships`, `/api/growth/partnerships`)

1. Public prospects submit Business Name, HTTPS Website, Contact Person, Business Email, Country, Partnership Type (`brand_onboarding`, `affiliate_merchant`, `distribution_media`, `regional_expansion`, `strategic_sponsor`), and Proposal.
2. Public endpoint enforces `checkPublicRateLimit` and `validateSafeExternalUrl`.
3. Submissions insert into `partnership_applications` (`status = 'submitted'`) and queue a `partnership_notification` confirmation record.
4. Administrators review applications in **Growth & Marketing**, transition status (`under_review`, `approved`, `declined`), and record audit logs in `admin_audit_logs`.

---

## 5. Content Marketing, Social Sharing & Email Governance

- **Editorial Management (`/guides`, `/guides/[slug]`, `/api/admin/content`):** Publish Articles, Product Discovery Guides, Country Collections, and Category Guides directly into `platform_content` with automatic Schema.org `Article` JSON-LD and Open Graph metadata.
- **Social Sharing (`<SocialShareBar />`):** Integrated across `/brands/[slug]`, `/products/[slug]`, `/guides/[slug]`, and `/explore/[slug]` with X, LinkedIn, WhatsApp, and Copy Link buttons.
- **Email Marketing & Unsubscribe (`/api/growth/emails`, `/unsubscribe`):**
  - Pre-seeded templates: `welcome_customer`, `brand_registration`, `verification_update`, `customer_newsletter`, `partnership_notification`.
  - Marketing dispatches strictly filter `consent_granted = true AND unsubscribed_at IS NULL` and attach unique `/unsubscribe?token=...` opt-out links.

---

## 6. International Expansion & Growth Experiments

- **International Setup (`src/lib/growth/i18n.ts`, `<LocaleCurrencySelector />`):** Supports country hubs (`/countries/indian-brands`, `american-brands`, `japanese-brands`, `british-brands`, `german-brands`), display currency conversion (`USD`, `INR`, `GBP`, `EUR`, `JPY`), and language/region preference persistence (`brandora_locale`, `brandora_currency`).
- **Growth Experiments (`/api/growth/experiments`):** Create multi-variant experiments linked to target routes (`?exp=<key>&var=<variant>`) and inspect real conversion percentages (`conversions / landing_views`).
