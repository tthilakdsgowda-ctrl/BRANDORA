import type { SupabaseClient } from "@supabase/supabase-js";

export type LegalDocKey =
  | "privacy-policy"
  | "terms-and-conditions"
  | "cookie-policy"
  | "advertising-policy"
  | "affiliate-disclosure"
  | "brand-verification-policy"
  | "refund-policy"
  | "copyright-policy"
  | "acceptable-use-policy"
  | "contact-and-support";

export interface LegalDocumentTemplate {
  doc_key: LegalDocKey;
  title: string;
  version: string;
  summary: string;
  content: string;
  review_status:
    | "draft_pending_legal_review"
    | "counsel_reviewed_approved"
    | "archived";
  updated_at: string;
}

export const LEGAL_DOCUMENT_TEMPLATES: LegalDocumentTemplate[] = [
  {
    doc_key: "privacy-policy",
    title: "Privacy Policy",
    version: "1.0-draft",
    summary:
      "How BRANDORA minimizes, isolates, exports, and deletes customer and business personal data.",
    content:
      "DRAFT TEMPLATE (Requires Qualified Legal Counsel Review): BRANDORA collects only essential account identifiers, preferences, and verified business contact fields. Personal data is isolated by PostgreSQL Row Level Security (RLS), exportable via /api/customer/export, and permanently deletable via /api/customer/account.",
    review_status: "draft_pending_legal_review",
    updated_at: "2026-12-04",
  },
  {
    doc_key: "terms-and-conditions",
    title: "Terms and Conditions",
    version: "1.0-draft",
    summary:
      "Platform access terms for shoppers, brand owners, and advertisers.",
    content:
      "DRAFT TEMPLATE (Requires Qualified Legal Counsel Review): BRANDORA operates as a brand discovery and comparison platform connecting users directly with official brand websites and approved merchant partners.",
    review_status: "draft_pending_legal_review",
    updated_at: "2026-12-04",
  },
  {
    doc_key: "cookie-policy",
    title: "Cookie Policy",
    version: "1.0-draft",
    summary:
      "Essential authentication session cookies and opt-in analytics storage.",
    content:
      "DRAFT TEMPLATE (Requires Qualified Legal Counsel Review): BRANDORA uses strictly necessary session cookies for Supabase authentication and loads optional Google Analytics only after explicit user consent.",
    review_status: "draft_pending_legal_review",
    updated_at: "2026-12-04",
  },
  {
    doc_key: "advertising-policy",
    title: "Advertising Policy",
    version: "1.0-draft",
    summary:
      "Strict moderation standards for SPONSORED placements and landing pages.",
    content:
      "DRAFT TEMPLATE (Requires Qualified Legal Counsel Review): Paid placements must display clear SPONSORED labels, resolve to safe HTTPS destinations, and avoid fraudulent, misleading, prohibited, or copyright-infringing creatives.",
    review_status: "draft_pending_legal_review",
    updated_at: "2026-12-04",
  },
  {
    doc_key: "affiliate-disclosure",
    title: "Affiliate Disclosure",
    version: "1.0-draft",
    summary:
      "Transparency regarding commission-bearing partner links and independent organic search.",
    content:
      "DRAFT TEMPLATE (Requires Qualified Legal Counsel Review): When approved affiliate partnerships are active, BRANDORA discloses partner commission links near outbound merchant buttons. Affiliate relationships never alter organic brand or product rankings.",
    review_status: "draft_pending_legal_review",
    updated_at: "2026-12-04",
  },
  {
    doc_key: "brand-verification-policy",
    title: "Brand Verification Policy",
    version: "1.0-draft",
    summary:
      "Domain, business email, and supporting evidence checks plus annual re-review.",
    content:
      "DRAFT TEMPLATE (Requires Qualified Legal Counsel Review): Verified badges are issued only after manual administrator review of official website ownership, business email, and supporting registration documents, with annual re-review.",
    review_status: "draft_pending_legal_review",
    updated_at: "2026-12-04",
  },
  {
    doc_key: "refund-policy",
    title: "Refund Policy",
    version: "1.0-draft",
    summary:
      "Refund review criteria for advertising campaigns and brand subscriptions.",
    content:
      "DRAFT TEMPLATE (Requires Qualified Legal Counsel Review): Eligible refunds for rejected campaigns or billing disputes are reviewed by authorized finance administrators and processed through Stripe or Razorpay.",
    review_status: "draft_pending_legal_review",
    updated_at: "2026-12-04",
  },
  {
    doc_key: "copyright-policy",
    title: "Copyright & Trademark Policy",
    version: "1.0-draft",
    summary:
      "IP infringement & brand impersonation takedown reporting workflow.",
    content:
      "DRAFT TEMPLATE (Requires Qualified Legal Counsel Review): Rights holders may submit copyright, trademark, or brand impersonation complaints at /legal/report-ip with ownership evidence for rapid moderation review.",
    review_status: "draft_pending_legal_review",
    updated_at: "2026-12-04",
  },
  {
    doc_key: "acceptable-use-policy",
    title: "Acceptable Use Policy",
    version: "1.0-draft",
    summary:
      "Zero tolerance for click fraud, spam registrations, scraping abuse, and malicious links.",
    content:
      "DRAFT TEMPLATE (Requires Qualified Legal Counsel Review): Automated click/impression inflation, deceptive impersonation, malicious redirects, and unauthorized scraping result in immediate account suspension.",
    review_status: "draft_pending_legal_review",
    updated_at: "2026-12-04",
  },
  {
    doc_key: "contact-and-support",
    title: "Contact and Support",
    version: "1.0-draft",
    summary: "Platform security, legal, privacy, and advertiser support channels.",
    content:
      "DRAFT TEMPLATE (Requires Qualified Legal Counsel Review): Replace with your official corporate registered address, DPO privacy inbox, and Trust & Safety escalation email before production launch.",
    review_status: "draft_pending_legal_review",
    updated_at: "2026-12-04",
  },
];

/**
 * Validates external URLs for safety against XSS/SSRF/credential spoofing/malicious schemes.
 */
export function validateSafeExternalUrl(rawUrl: string): {
  safe: boolean;
  reason?: string;
} {
  try {
    const trimmed = rawUrl.trim();
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { safe: false, reason: "Only HTTP/HTTPS URLs are permitted." };
    }
    if (parsed.username || parsed.password) {
      return {
        safe: false,
        reason: "URLs containing embedded userinfo credentials are rejected.",
      };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.endsWith(".local") ||
      !host.includes(".")
    ) {
      return {
        safe: false,
        reason: "Local, private network, or malformed hostnames are blocked.",
      };
    }
    return { safe: true };
  } catch {
    return { safe: false, reason: "Invalid URL format." };
  }
}

const publicRateBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * In-memory sliding-window rate limiter for public unauthenticated endpoints
 * (analytics ingest, newsletter, verification resend, discovery assistant).
 * Production multi-instance clusters can swap the backing store for Upstash/Redis.
 */
export function checkPublicRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const entry = publicRateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    if (publicRateBuckets.size > 10000) {
      publicRateBuckets.clear();
    }
    publicRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

export interface LiveFraudSignal {
  signalType:
    | "fake_brand"
    | "suspicious_clicks"
    | "invalid_affiliate_conversion"
    | "payment_fraud"
    | "spam_account"
    | "malicious_url"
    | "duplicate_product";
  severity: "low" | "medium" | "high";
  count: number;
  summary: string;
}

/**
 * Queries real PostgreSQL tables for active security/fraud anomalies (never fabricates alerts).
 */
export async function scanLiveFraudSignals(
  supabase: SupabaseClient
): Promise<LiveFraudSignal[]> {
  const [failedPayRes, reversedAffRes, productsRes, brandsRes, susLoginsRes] =
    await Promise.all([
      supabase
        .from("payments")
        .select("id", { count: "exact", head: true })
        .eq("status", "failed"),
      supabase
        .from("affiliate_conversions")
        .select("id", { count: "exact", head: true })
        .in("commission_status", ["reversed", "rejected"]),
      supabase.from("products").select("id, title").limit(1000),
      supabase
        .from("brands")
        .select("id, official_url, approval_status")
        .limit(500),
      supabase
        .from("security_login_events")
        .select("id", { count: "exact", head: true })
        .eq("is_suspicious", true),
    ]);

  const signals: LiveFraudSignal[] = [];

  if ((failedPayRes.count ?? 0) > 0) {
    signals.push({
      signalType: "payment_fraud",
      severity: (failedPayRes.count ?? 0) >= 5 ? "high" : "medium",
      count: failedPayRes.count ?? 0,
      summary: `${failedPayRes.count} failed payment transaction(s) logged for review.`,
    });
  }

  if ((reversedAffRes.count ?? 0) > 0) {
    signals.push({
      signalType: "invalid_affiliate_conversion",
      severity: "medium",
      count: reversedAffRes.count ?? 0,
      summary: `${reversedAffRes.count} rejected or reversed affiliate conversion(s) detected.`,
    });
  }

  // Detect duplicate titles across products
  const seen = new Map<string, number>();
  for (const p of productsRes.data ?? []) {
    const key = p.title.trim().toLowerCase();
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  const dupCount = Array.from(seen.values()).filter((c) => c > 1).length;
  if (dupCount > 0) {
    signals.push({
      signalType: "duplicate_product",
      severity: "low",
      count: dupCount,
      summary: `${dupCount} duplicate product title group(s) flagged for moderation.`,
    });
  }

  // Detect suspicious/unsafe brand URLs
  const unsafeBrands = (brandsRes.data ?? []).filter(
    (b) => !validateSafeExternalUrl(b.official_url).safe
  ).length;
  if (unsafeBrands > 0) {
    signals.push({
      signalType: "malicious_url",
      severity: "high",
      count: unsafeBrands,
      summary: `${unsafeBrands} brand record(s) have invalid or unsafe official URLs.`,
    });
  }

  if ((susLoginsRes.count ?? 0) > 0) {
    signals.push({
      signalType: "spam_account",
      severity: "medium",
      count: susLoginsRes.count ?? 0,
      summary: `${susLoginsRes.count} suspicious new-device sign-in(s) recorded.`,
    });
  }

  return signals;
}
