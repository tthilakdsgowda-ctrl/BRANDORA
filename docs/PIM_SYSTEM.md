# BRANDORA Product Information Management (PIM) Documentation

> **Integrity Guarantee:** Product completeness scores measure catalog field hygiene only and never certify product authenticity. External synchronization updates (`pim_sync_logs`) record exact successes, partial broken-URL findings, or HTTP errors without ever masking failures.

---

## 1. Architecture & Integration

BRANDORA PIM extends `public.products`, `public.brands`, `public.categories`, and the AI Categorization module (`/api/ai/categorize`):
- **Schema Extension ([0016_pim_system.sql](file:///c:/Users/Lenovo/Desktop/BRANDORA/supabase/migrations/0016_pim_system.sql)):** Adds `sku`, `model_number`, `subcategory`, `country_code`, `image_url`, `image_hash`, `quality_score`, `last_synced_at`, and `has_broken_url` to `products`, plus 6 new RLS-secured tables (`pim_quality_configs`, `product_variations`, `pim_import_jobs`, `pim_duplicate_candidates`, `pim_feeds`, `pim_sync_logs`, `product_history`).
- **Large-Catalogue Performance:** Uses server-side pagination (`page`, `limit <= 50`), partial indexes on `(brand_id, sku)` and `(brand_id, model_number)`, quality indexes, and 50-row batched checkpoint imports (`last_checkpoint_row`).

---

## 2. Bulk CSV & Excel (`.xlsx`) Import Pipeline (`/api/pim/import`)

1. **Upload & Validation:** Accepts `.csv` (RFC-4180 parser) and `.xlsx` (OOXML ZIP+XML parser verifying `PK\x03\x04` signature), capped at `5MB` and `2,000` rows per upload.
2. **Preview & Column Mapping (`mode = "preview"`):** Extracts headers, auto-suggests `PIM_TARGET_FIELDS` mappings, checks duplicate risk, and returns row validation errors before writing.
3. **Chunked Execution (`mode = "execute"`):** Checks subscription `productLimit` via `getBrandSubscription()`, inserts products + `product_variations`, flags duplicates into `pim_duplicate_candidates` (never auto-merges!), writes `product_history` baselines, and logs `pim_import_jobs`.

---

## 3. Quality Score, Duplicate Review, Sync & Audit Trail

- **Quality Score ([core.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/lib/pim/core.ts)):** Configurable `0–100` completeness formula (`title`, `sku`, `model_number`, `description`, `category`, `image_url`, `price_currency`, `official_store_url`, `country_code`, `variations`).
- **Duplicate Review (`/api/pim/duplicates`):** Compares SKU, Model Number, Normalized Title, Official Store URL, and Image URL hash; queues candidates as `pending_review` for explicit owner/admin decision (`kept_separate`, `dismissed`, or `confirmed_duplicate_merged`).
- **Feed Synchronization & Broken URL Scanner (`/api/pim/sync`):** Only feeds with `is_approved_source = true AND is_active = true` may sync updates; `check_broken_urls` inspects product URLs with timeouts and records `broken_urls_detected` + errors cleanly.
- **Dashboards:** [BrandPimConsole.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/BrandPimConsole.tsx) (`PIM Bulk & Sync` tab) and [AdminPimPanel.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/AdminPimPanel.tsx) (`PIM Catalog Ops` tab).
