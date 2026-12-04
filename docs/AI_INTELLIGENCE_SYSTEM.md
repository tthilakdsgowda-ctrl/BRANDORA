# BRANDORA AI Intelligence Architecture & Operations Guide

> **Grounding & Integrity Rule:** Every AI recommendation, conversational search result, trend metric, and similarity suggestion operates exclusively on verified PostgreSQL records (or the illustrative local catalog only when Supabase env is unconfigured). BRANDORA AI never fabricates products, prices, availability, reviews, or unsupported authenticity claims.

---

## 1. AI Capabilities & Integrations

| Capability | Endpoint / Module | Highlights |
| --- | --- | --- |
| **AI Shopping Assistant & NLU** | `POST /api/discovery/assistant` · [AIShoppingAssistant.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/AIShoppingAssistant.tsx) | Extracts category, brand, "alternatives to X", country, budget, currency (`USD`/`INR`/`GBP`/`EUR`/`JPY`), attributes, and preferences; supports modifiable filter chips and real product/brand cards. |
| **Recommendations & Personalized Homepage** | `GET /api/customer/recommendations` · [PersonalizedHomepageSections.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/PersonalizedHomepageSections.tsx) | Displays Recommended for You, Similar Brands, Recently Viewed, Trending Products, New Discoveries, and Popular Categories; respects `privacy_consent.personalization` and labels sponsored placements. |
| **Similar Product Discovery** | `GET /api/ai/similar` · [SimilarProductsSection.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/SimilarProductsSection.tsx) | Multi-factor attribute/category/price-tier/style similarity engine + `product_embeddings` `vector(1536)` schema (`pgvector`) with zero unverified authenticity claims. |
| **AI Brand Writing Assistant** | `/api/ai/brand-writer` · [BrandAiStudio.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/BrandAiStudio.tsx) | Generates descriptions, intros, brand stories, SEO titles, meta descriptions, and social copy saved as `pending_review` in `ai_generated_drafts` requiring human approval before publication. |
| **AI Product Categorization** | `/api/ai/categorize` · [BrandAiStudio.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/BrandAiStudio.tsx) | Suggests taxonomy categories, subcategories, tags, search keywords, and clean descriptions awaiting brand-owner/admin approval. |
| **Internal Trend Analytics** | `GET /api/ai/trends` · [/trends](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/trends/page.tsx) | Computes popular searches, rising search terms, trending categories, most-viewed brands, and country engagement from internal `discovery_events` only. |
| **Admin AI Control Center** | `/api/admin/ai` · [AdminAiControlPanel.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/AdminAiControlPanel.tsx) | Enables/disables individual AI features, edits prompts, monitors daily tokens/costs/cache hits/errors, and reviews generated drafts. |

---

## 2. Environment Configuration & External Dependencies

- **Mandatory:** Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) + migration `0014_ai_intelligence.sql` (`pgvector` extension enabled).
- **Optional External LLM Enhancement (`OPENAI_API_KEY`, `OPENAI_MODEL`):** Kept strictly server-side in Node/Next route handlers. If absent or if OpenAI requests fail/timeout, BRANDORA degrades gracefully to deterministic NLU, structured SQL filtering, and template synthesis without breaking user discovery.

---

## 3. AI Safety, Privacy & Cost Control

- **Prompt Injection & Output Hygiene:** `sanitizeAiInput()` filters control characters and override/SQL/script payloads; `validateAiTextOutput()` strips HTML and unsupported guarantee/cure claims.
- **Data Access Restriction:** Queries project only approved/published public brand & product fields (`approval_status = 'approved'`, `listing_status = 'published'`), never exposing private verification documents, emails, or payment records.
- **Caching, Rate Limits & Budgets:** `checkAiFeatureAccess()` enforces per-IP/user sliding-window limits, Admin disable switches, and daily request budgets; `cache.ts` caches hot NLU/similarity/trend responses (`30s–120s` TTL); `ai_usage_logs` logs anonymized token & micro-cent cost telemetry without raw PII.
