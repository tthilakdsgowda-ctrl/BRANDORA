# BRANDORA Trust, Security, and Legal Compliance Architecture

> **Important Compliance Notice:** Technical controls implemented here enforce defense-in-depth, auditability, and draft-gating, **not** automatic legal certification (GDPR, CCPA/CPRA, PCI-DSS, DMCA Safe Harbor, or SOC 2). All 10 legal documents seed as `draft_pending_legal_review` and must be reviewed and approved by qualified legal counsel before public legal reliance.

---

## 1. Versioned Legal Page Management (`/legal`, `/legal/[slug]`, `/api/legal`)

Ten editable, versioned legal documents are stored in PostgreSQL (`legal_documents` + `legal_document_versions`):

1. `privacy-policy` — Privacy Policy
2. `terms-and-conditions` — Terms and Conditions
3. `cookie-policy` — Cookie Policy
4. `advertising-policy` — Advertising Policy
5. `affiliate-disclosure` — Affiliate Disclosure
6. `brand-verification-policy` — Brand Verification Policy
7. `refund-policy` — Refund Policy
8. `copyright-policy` — Copyright Policy
9. `acceptable-use-policy` — Acceptable Use Policy
10. `contact-and-support` — Contact and Support

- **Version Snapshots:** Admin edits through `PATCH /api/legal` snapshot prior revisions into `legal_document_versions` and record `legal.update` in `admin_audit_logs`.
- **Counsel Sign-Off Gate:** Switching `review_status` to `counsel_reviewed_approved` requires `counselReviewed: true` in the server request.

---

## 2. Brand Verification, Expiry & Re-Review

- Brand verification requests capture official URL (`validateSafeExternalUrl` HTTPS check), business verification email, and private Supabase Storage evidence documents.
- Admin approval (`POST /api/admin/approvals` or `PATCH /api/admin/brands` with `action: "verify"`) stamps:
  - `is_verified = true`
  - `verified_at = now()`
  - `verification_expires_at = verified_at + 365 days`
  - `re_review_required = false`
- Admins can revoke or trigger re-review via `action: "re_review"` or inspect upcoming expirations inside the Admin Dashboard **Trust, Legal & Security** tab (`/api/admin/security`).

---

## 3. Customer & Admin Account Security

- **Login Account Guard & Unfamiliar Device Alerts (`/api/auth/login`):**
  - Blocks `suspended` and `deleted` profiles (`403 Forbidden`).
  - Records hashed client fingerprint metadata in `security_login_events`; flags unfamiliar devices (`is_suspicious: true`) and dispatches an in-app security notification (`dispatchNotification`).
- **Optional Two-Factor Authentication (`/api/auth/mfa`, `<MfaEnrollmentCard />`):**
  - Supports TOTP enrollment (`enroll`), challenge verification (`verify`), factor listing (`GET`), and removal (`unenroll`) via `supabase.auth.mfa` for both Customer and Admin dashboards.
- **Privacy Controls, Export & Deletion:**
  - Explicit consent records (`consent_records`), personal data export (`/api/customer/export`), and account deletion (`/api/customer/account`).

---

## 4. Transport Security, RLS & Input Safety

- **Middleware (`src/middleware.ts`):**
  - Enforces HTTPS (`308` redirect on non-local HTTP requests in production).
  - Applies strict security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Strict-Transport-Security` in production).
- **URL Validation (`validateSafeExternalUrl`):**
  - Rejects `javascript:`, `data:`, `vbscript:`, `file:`, non-HTTP(S) schemes, embedded credentials, and localhost/private IPv4 targets (`127.x`, `10.x`, `192.168.x`, `169.254.x`).
- **PostgreSQL RLS (`supabase/migrations/0011_trust_security_legal.sql`):**
  - Enforces strict Row Level Security across `legal_documents`, `legal_document_versions`, `ip_complaints`, `security_incidents`, `fraud_alerts`, `security_login_events`, and `consent_records`.
  - No payment card numbers or CVC fields are stored; financial processing stays delegated to server-verified Stripe and Razorpay flows.

---

## 5. Fraud Detection, Ad Moderation, IP Complaints & Incident Response

- **Live Fraud Detection (`scanLiveFraudSignals`):** Flags failed payment clusters, rejected/reversed affiliate conversions, duplicate product title groups, unsafe brand URLs, and suspicious sign-ins.
- **Moderation & Ad Reporting (`/api/trust/reports`):** Allows signed-in users to report ads, impersonation, brands, or products; admins can resolve reports and optionally pause ad campaigns directly.
- **Copyright, Trademark & Impersonation Complaints (`/legal/report-ip`, `/api/trust/complaints`):** Public rate-limited submission pipeline creating trackable complaint records and admin resolution trails.
- **Security Incidents (`/api/admin/security`):** Severity-classified (`low`, `medium`, `high`, `critical`) incident creation and workflow resolution (`open`, `investigating`, `resolved`, `dismissed`) with mandatory audit logging.

---

## 6. Data Retention & Backup Operations

- Analytics event fingerprinting uses a daily rotating SHA-256 hash rather than raw IP retention.
- Governance audit logs (`admin_audit_logs`) remain append-only.
- Production deployments should enable Supabase Point-in-Time Recovery (PITR) and automated daily encrypted backups prior to public launch.
