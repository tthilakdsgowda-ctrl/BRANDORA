# BRANDORA BUSINESS NETWORK (B2B) Documentation

> **Integrity Standard:** Illustrative sample profiles (`SAMPLE_B2B_DIRECTORY`) carry explicit `Illustrative Sample Profile` and `unverified` markers when the database is empty/unconfigured. No supplier credentials, verifications, transactions, or partnerships are ever fabricated.

---

## 1. Architecture & Reusable Platform Connections

The B2B Business Network integrates directly with core BRANDORA modules:
- **Authentication & Accounts:** Supabase Auth (`getSessionContext`) and `profiles`.
- **Subscriptions & Advertising:** Reuses BRANDORA's tiered listing concepts (`free`, `featured`, `premium_supplier`, `sponsored` with visible `SPONSORED` labels) and `/dashboard/advertising` / `/pricing` Stripe & Razorpay payment rails.
- **Security & Uploads:** Reuses `validateSafeExternalUrl()`, `validateUploadedFileSignature()` (`b2b-attachments`), `checkPublicRateLimit()`, `dispatchNotification()`, `requireAdminPermission()`, and `writeAdminAuditLog()`.

---

## 2. Database Tables (`supabase/migrations/0015_business_network.sql`)

All 9 B2B tables enforce foreign keys, indexes, constraints, and PostgreSQL Row Level Security (`ENABLE ROW LEVEL SECURITY`):
1. `business_categories`: Pre-seeded with all 10 categories (`manufacturers`, `suppliers`, `wholesalers`, `distributors`, `retailers`, `importers`, `exporters`, `private-label-manufacturers`, `packaging-companies`, `logistics-providers`).
2. `business_profiles`: Company overview, country, industry, category, capabilities, MOQ, approval & verification status (`chk_b2b_verified_requires_approved`), listing tier, and metrics.
3. `business_products`: Wholesale products/services linked to `business_profiles`.
4. `business_verification_requests`: Registration/tax evidence queue moderated by administrators.
5. `wholesale_enquiries`: Structured RFQ workflow (`new`, `contacted`, `negotiating`, `quotation_sent`, `accepted`, `rejected`, `completed`) + attachments + notifications.
6. `business_conversations`: Participant-locked B2B threads (`participant_one_id <> participant_two_id`, `is_blocked`, `blocked_by`).
7. `business_messages`: Text + attachment messages enforcing conversation participation and `!is_blocked`.
8. `b2b_partnership_opportunities`: Filterable `distributor`, `manufacturing`, `wholesale`, `retail`, `private_label`, and `international_expansion` briefs.
9. `business_reports`: User abuse/impersonation report queue moderated by administrators.

---

## 3. Routes & User Flows

- **Directory & Advanced Search:** [/business-network](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/business-network/page.tsx) (filters: Country, Industry, Category, Product Type, Business Type, Max MOQ, Verified Only, Keyword, Pagination).
- **Business Profile & Enquiry Submission:** [/business-network/[slug]](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/business-network/%5Bslug%5D/page.tsx).
- **Partnership Opportunities:** [/business-network/opportunities](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/business-network/opportunities/page.tsx).
- **B2B Console:** [/dashboard/business](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/dashboard/business/page.tsx) (Analytics, Profile/Products/Verification, Wholesale Enquiries, B2B Chat + Attachments + Block/Report, Partnerships, Premium Tiers).
- **Admin Moderation:** [AdminB2bPanel.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/AdminB2bPanel.tsx) inside `/dashboard/admin` -> *Business Network*.
