-- ============================================================================
-- BRANDORA Phase 13: Trust, Security, Legal Versioning, IP & Incident Management
-- Connects to existing profiles, brands, ads, moderation_reports & audit_logs
-- ============================================================================

-- 1. Legal Document Management & Version History
create table if not exists public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  doc_key text not null unique check (
    doc_key in (
      'privacy-policy',
      'terms-and-conditions',
      'cookie-policy',
      'advertising-policy',
      'affiliate-disclosure',
      'brand-verification-policy',
      'refund-policy',
      'copyright-policy',
      'acceptable-use-policy',
      'contact-and-support'
    )
  ),
  title text not null,
  version text not null default '1.0-draft',
  summary text not null default '',
  content text not null,
  review_status text not null default 'draft_pending_legal_review' check (
    review_status in ('draft_pending_legal_review', 'counsel_reviewed_approved', 'archived')
  ),
  reviewed_by_counsel_note text,
  is_published boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.legal_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.legal_documents(id) on delete cascade,
  doc_key text not null,
  version text not null,
  content text not null,
  review_status text not null,
  change_note text,
  edited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

drop trigger if exists trg_legal_documents_updated_at on public.legal_documents;
create trigger trg_legal_documents_updated_at
  before update on public.legal_documents
  for each row execute function public.set_updated_at();

alter table public.legal_documents enable row level security;
alter table public.legal_document_versions enable row level security;

drop policy if exists "legal_documents_public_read" on public.legal_documents;
create policy "legal_documents_public_read"
  on public.legal_documents for select
  using (is_published = true or public.is_admin());

drop policy if exists "legal_documents_admin_manage" on public.legal_documents;
create policy "legal_documents_admin_manage"
  on public.legal_documents for all
  using (public.has_admin_tier(array['super_admin', 'admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin']));

drop policy if exists "legal_doc_versions_admin_read" on public.legal_document_versions;
create policy "legal_doc_versions_admin_read"
  on public.legal_document_versions for select
  using (public.is_admin());

-- Seed all 10 Legal Templates strictly as draft_pending_legal_review
insert into public.legal_documents (doc_key, title, version, summary, content, review_status)
values
  ('privacy-policy', 'Privacy Policy', '1.0-draft', 'How BRANDORA collects, minimizes, protects, exports, and deletes user account data.', 'DRAFT TEMPLATE — Requires qualified legal counsel review before production reliance. Covers minimal account profile fields, Supabase Row Level Security isolation, user-requested JSON data export, and permanent deletion controls.', 'draft_pending_legal_review'),
  ('terms-and-conditions', 'Terms and Conditions', '1.0-draft', 'Platform access terms for shoppers, registered brands, and advertisers.', 'DRAFT TEMPLATE — Requires qualified legal counsel review. Governs BRANDORA discovery usage, direct official store routing, and prohibited misuse.', 'draft_pending_legal_review'),
  ('cookie-policy', 'Cookie Policy', '1.0-draft', 'Essential authentication cookies and optional consent-gated analytics storage.', 'DRAFT TEMPLATE — Requires qualified legal counsel review. Essential session cookies maintain login state; optional GA4 analytics requires explicit opt-in.', 'draft_pending_legal_review'),
  ('advertising-policy', 'Advertising Policy', '1.0-draft', 'Moderation standards for SPONSORED placements, truthfulness, and prohibited goods.', 'DRAFT TEMPLATE — Requires qualified legal counsel review. Rejects fraudulent ads, misleading claims, malicious URLs, prohibited products, and copyright violations.', 'draft_pending_legal_review'),
  ('affiliate-disclosure', 'Affiliate Disclosure', '1.0-draft', 'Transparent disclosure of partner commission relationships across approved networks.', 'DRAFT TEMPLATE — Requires qualified legal counsel review. BRANDORA may earn commissions from qualifying purchases made through clearly disclosed affiliate links without affecting organic search rankings.', 'draft_pending_legal_review'),
  ('brand-verification-policy', 'Brand Verification Policy', '1.0-draft', 'Domain, business email, and supporting document verification criteria and annual re-review.', 'DRAFT TEMPLATE — Requires qualified legal counsel review. Verified badges require manual review and are subject to annual re-verification or revocation on impersonation.', 'draft_pending_legal_review'),
  ('refund-policy', 'Refund Policy', '1.0-draft', 'Refund eligibility and review rules for advertising campaigns and paid subscriptions.', 'DRAFT TEMPLATE — Requires qualified legal counsel review. Refunds are reviewed by authorized administrators and issued via Stripe or Razorpay with full audit logging.', 'draft_pending_legal_review'),
  ('copyright-policy', 'Copyright & Trademark Policy', '1.0-draft', 'Notice-and-takedown procedure for intellectual property owners and brand impersonation claims.', 'DRAFT TEMPLATE — Requires qualified legal counsel review. Rights holders can submit structured IP complaints at /legal/report-ip for administrative review.', 'draft_pending_legal_review'),
  ('acceptable-use-policy', 'Acceptable Use Policy', '1.0-draft', 'Rules prohibiting scraping abuse, click fraud, fake accounts, spam, and malicious URLs.', 'DRAFT TEMPLATE — Requires qualified legal counsel review. Automated abuse triggers rate limiting, fraud alerts, and account suspension.', 'draft_pending_legal_review'),
  ('contact-and-support', 'Contact and Support', '1.0-draft', 'Official trust, safety, privacy, and merchant support channels.', 'DRAFT TEMPLATE — Update with verified corporate entity address and legal support mailbox reviewed by legal counsel prior to launch.', 'draft_pending_legal_review')
on conflict (doc_key) do nothing;

-- 2. Brand Verification Expiry & Re-Review Columns
alter table public.brands
  add column if not exists verified_at timestamptz,
  add column if not exists verification_expires_at timestamptz,
  add column if not exists re_review_required boolean not null default false;

-- Expand moderation_reports target types to include advertisement & impersonation
alter table public.moderation_reports drop constraint if exists moderation_reports_target_type_check;
alter table public.moderation_reports add constraint moderation_reports_target_type_check check (
  target_type in ('customer', 'brand', 'product', 'advertisement', 'impersonation')
);

-- 3. Copyright, Trademark & Impersonation Complaints
create table if not exists public.ip_complaints (
  id uuid primary key default gen_random_uuid(),
  complainant_name text not null check (char_length(trim(complainant_name)) >= 2),
  complainant_email text not null check (complainant_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  organization text not null default '',
  complaint_type text not null check (complaint_type in ('copyright', 'trademark', 'brand_impersonation')),
  affected_url text not null,
  affected_entity_type text not null default 'brand' check (affected_entity_type in ('brand', 'product', 'advertisement', 'other')),
  affected_entity_id uuid,
  ownership_claim text not null check (char_length(trim(ownership_claim)) >= 5),
  evidence_description text not null check (char_length(trim(evidence_description)) >= 10),
  evidence_url text,
  contact_phone text,
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'action_taken', 'dismissed')),
  resolution_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_ip_complaints_updated_at on public.ip_complaints;
create trigger trg_ip_complaints_updated_at
  before update on public.ip_complaints
  for each row execute function public.set_updated_at();

alter table public.ip_complaints enable row level security;

drop policy if exists "ip_complaints_public_insert" on public.ip_complaints;
create policy "ip_complaints_public_insert"
  on public.ip_complaints for insert
  with check (true);

drop policy if exists "ip_complaints_admin_manage" on public.ip_complaints;
create policy "ip_complaints_admin_manage"
  on public.ip_complaints for select
  using (public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

drop policy if exists "ip_complaints_admin_update" on public.ip_complaints;
create policy "ip_complaints_admin_update"
  on public.ip_complaints for update
  using (public.has_admin_tier(array['super_admin', 'admin', 'moderator']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'moderator']));

-- 4. Internal Security Incidents & Fraud Alerts
create table if not exists public.security_incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) >= 3),
  category text not null check (
    category in ('auth_anomaly', 'fraud_click', 'payment_anomaly', 'malicious_url', 'unauthorized_access', 'data_protection', 'other')
  ),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'investigating', 'contained', 'resolved', 'closed')),
  description text not null,
  investigation_notes text not null default '',
  resolution_summary text,
  reported_by uuid references public.profiles(id) on delete set null,
  assigned_to uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_security_incidents_updated_at on public.security_incidents;
create trigger trg_security_incidents_updated_at
  before update on public.security_incidents
  for each row execute function public.set_updated_at();

alter table public.security_incidents enable row level security;

drop policy if exists "security_incidents_admin_only" on public.security_incidents;
create policy "security_incidents_admin_only"
  on public.security_incidents for all
  using (public.has_admin_tier(array['super_admin', 'admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin']));

create table if not exists public.fraud_alerts (
  id uuid primary key default gen_random_uuid(),
  signal_type text not null check (
    signal_type in ('fake_brand', 'suspicious_clicks', 'invalid_affiliate_conversion', 'payment_fraud', 'spam_account', 'malicious_url', 'duplicate_product')
  ),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  entity_type text not null,
  entity_id uuid,
  summary text not null,
  details jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_fraud_alerts_updated_at on public.fraud_alerts;
create trigger trg_fraud_alerts_updated_at
  before update on public.fraud_alerts
  for each row execute function public.set_updated_at();

alter table public.fraud_alerts enable row level security;

drop policy if exists "fraud_alerts_admin_only" on public.fraud_alerts;
create policy "fraud_alerts_admin_only"
  on public.fraud_alerts for all
  using (public.has_admin_tier(array['super_admin', 'admin', 'moderator', 'finance_admin']))
  with check (public.has_admin_tier(array['super_admin', 'admin', 'moderator', 'finance_admin']));

-- 5. Login Fingerprints & Consent Ledger
create table if not exists public.security_login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_fingerprint text not null,
  is_suspicious boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.security_login_events enable row level security;

drop policy if exists "security_login_events_own_or_admin" on public.security_login_events;
create policy "security_login_events_own_or_admin"
  on public.security_login_events for select
  using (auth.uid() = user_id or public.is_admin());

create table if not exists public.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  consent_type text not null check (
    consent_type in ('cookies', 'analytics', 'privacy_policy', 'marketing', 'advertising_policy')
  ),
  granted boolean not null,
  policy_version text not null default '1.0-draft',
  recorded_at timestamptz not null default now()
);

alter table public.consent_records enable row level security;

drop policy if exists "consent_records_own_or_admin" on public.consent_records;
create policy "consent_records_own_or_admin"
  on public.consent_records for select
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "consent_records_insert_own" on public.consent_records;
create policy "consent_records_insert_own"
  on public.consent_records for insert
  with check (auth.uid() = user_id or user_id is null);
