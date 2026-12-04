# BRANDORA Phase 24: Global Brand Intelligence & Competitor Analytics

## Overview
Phase 24 introduces privacy-conscious Business Intelligence, Product Analytics, Country/Category/Search Trend Intelligence, Public Competitor Discovery, Anonymized Cohort Benchmarking, CSV/PDF Exports, and Platform Admin Analytics integrated directly with BRANDORA's existing brand ownership, subscription tiers, and audit log infrastructure.

## Database Architecture (`0021_brand_intelligence_analytics.sql`)
1. `analytics_events` — Standardized privacy-conscious event log (`brand_profile_viewed`, `product_viewed`, `website_outbound_click`, `product_saved`, `brand_followed`, `category_viewed`, `search_performed`, `search_result_click`) with hourly deduplication (`dedup_bucket`, `is_duplicate`) and anonymous session identifiers.
2. `daily_brand_metrics` — Pre-aggregated per-brand daily totals (`profile_views`, `product_views`, `unique_sessions`, `outbound_clicks`, `follows`, `saves`).
3. `daily_product_metrics` — Per-product daily engagement rollups (`product_impressions`, `product_views`, `unique_sessions`, `outbound_clicks`, `saves`).
4. `category_metrics` — Aggregated category views, searches, and engagement counts.
5. `country_metrics` — Privacy-safe country-level aggregation (`brand_id` nullable for platform-level vs per-brand metrics).
6. `search_trends_aggregated` — Normalized search queries with `search_count`, `result_count`, `engagement_count` (RLS hides queries under minimum privacy threshold from non-admins).
7. `competitor_public_profiles` — Public competitor metadata with explicit provenance (`source_name`, `source_url`, `captured_at`, `last_verified_at`).
8. `benchmark_cohorts` — Anonymized cohort statistics enforcing `cohort_size >= min_cohort_threshold` (`>= 5` brands).
9. `report_exports` — Time-limited CSV/PDF download tokens scoped to owning user or admin.
10. `analytics_plan_configs` — Admin-configurable historical window, tracked product limits, CSV/PDF export, and cohort benchmarking access across `free`, `growth`, `pro`, `professional`, `business`, and `enterprise`.

## Metric Definitions & Privacy Safeguards
- **CTR (%)**: `(Outbound Website Clicks / (Profile Views + Product Views)) × 100`
- **Product Engagement Rate (%)**: `((Outbound Clicks + Product Saves) / Product Detail Views) × 100`
- **Search Engagement Rate (%)**: `(Search Result Clicks / Total Searches) × 100`
- **Platform Trend Scope**: Category and search trend views explicitly indicate they represent BRANDORA discovery activity rather than global market share.
- **Search Privacy Threshold**: Search queries require `MIN_SEARCH_THRESHOLD` (`>= 3` searches) before surfacing in trend reports to non-admins.
- **Benchmark Privacy Threshold**: Anonymized cohort averages require `MIN_BENCHMARK_COHORT_SIZE` (`>= 5` brands).
- **No Unverified Purchases**: Outbound website clicks are never reported as confirmed sales; purchase attribution remains restricted to verified Affiliate or Payment integrations.

## Known Limitations & External Dependencies
- Full historical data rollups and live queries require applying `supabase/migrations/0021_brand_intelligence_analytics.sql` in Supabase.
- Node.js runtime tests (`node --test`) and `next build` must run in a Node.js environment (`node`/`npm` are not installed in the current static Windows check container).
