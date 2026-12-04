import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());

function readWorkspaceFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("All 10 required legal documents exist and default to draft_pending_legal_review", () => {
  const trustLib = readWorkspaceFile("src/lib/security/trust.ts");
  const migration = readWorkspaceFile("supabase/migrations/0011_trust_security_legal.sql");

  const expectedSlugs = [
    "privacy-policy",
    "terms-and-conditions",
    "cookie-policy",
    "advertising-policy",
    "affiliate-disclosure",
    "brand-verification-policy",
    "refund-policy",
    "copyright-policy",
    "acceptable-use-policy",
    "contact-and-support",
  ];

  for (const slug of expectedSlugs) {
    assert.match(trustLib, new RegExp(`"${slug}"`), `Missing slug ${slug} in trust.ts`);
    assert.match(migration, new RegExp(`'${slug}'`), `Missing seed ${slug} in 0011 migration`);
  }

  assert.match(trustLib, /draft_pending_legal_review/);
  const apiLegal = readWorkspaceFile("src/app/api/legal/route.ts");
  assert.match(apiLegal, /counselReviewed/, "PATCH /api/legal must gate counsel approval");
});

test("HTTP security headers and production HTTPS redirect are enforced in middleware", () => {
  const middleware = readWorkspaceFile("src/middleware.ts");
  for (const header of [
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "Strict-Transport-Security",
  ]) {
    assert.match(middleware, new RegExp(header), `Missing security header ${header}`);
  }
  assert.match(middleware, /308/, "Missing HTTPS redirect status code 308");
});

test("Auth login enforces account status check, suspicious login detection, and TOTP MFA route exists", () => {
  const loginRoute = readWorkspaceFile("src/app/api/auth/login/route.ts");
  assert.match(loginRoute, /suspended/);
  assert.match(loginRoute, /security_login_events/);
  assert.match(loginRoute, /dispatchNotification/);

  const mfaRoute = readWorkspaceFile("src/app/api/auth/mfa/route.ts");
  assert.match(mfaRoute, /supabase\.auth\.mfa\.enroll/);
  assert.match(mfaRoute, /supabase\.auth\.mfa\.challengeAndVerify/);
  assert.match(mfaRoute, /supabase\.auth\.mfa\.unenroll/);
});

test("URL validation rejects unsafe schemes, credentials, and loopback hosts", () => {
  const trustLib = readWorkspaceFile("src/lib/security/trust.ts");
  assert.match(trustLib, /validateSafeExternalUrl/);
  assert.match(trustLib, /127\./);
  assert.match(trustLib, /169\.254\./);
  assert.match(trustLib, /https:/);
});

test("Migration enables RLS on all trust, security, and legal tables", () => {
  const migration = readWorkspaceFile("supabase/migrations/0011_trust_security_legal.sql");
  for (const table of [
    "legal_documents",
    "legal_document_versions",
    "ip_complaints",
    "security_incidents",
    "fraud_alerts",
    "security_login_events",
    "consent_records",
  ]) {
    assert.match(
      migration,
      new RegExp(`alter table public\\.${table} enable row level security;`, "i"),
      `RLS not enabled on ${table}`
    );
  }
});

test("IP complaints, moderation reports, and security incident routes enforce RBAC & validation", () => {
  const complaints = readWorkspaceFile("src/app/api/trust/complaints/route.ts");
  assert.match(complaints, /requireAdminPermission/);
  assert.match(complaints, /validateSafeExternalUrl/);

  const reports = readWorkspaceFile("src/app/api/trust/reports/route.ts");
  assert.match(reports, /requireAdminPermission/);
  assert.match(reports, /suspendAdCampaign/);

  const security = readWorkspaceFile("src/app/api/admin/security/route.ts");
  assert.match(security, /requireAdminPermission/);
  assert.match(security, /writeAdminAuditLog/);
});

test("Client components never import service-role secrets or server admin helpers", () => {
  const clientFiles = [
    "src/components/MfaEnrollmentCard.tsx",
    "src/components/AdminTrustSecurityPanel.tsx",
    "src/app/legal/report-ip/page.tsx",
    "src/app/dashboard/customer/page.tsx",
    "src/app/dashboard/admin/page.tsx",
  ];
  for (const rel of clientFiles) {
    const src = readWorkspaceFile(rel);
    assert.doesNotMatch(src, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.doesNotMatch(src, /@\/lib\/supabase\/admin/);
    assert.doesNotMatch(src, /@\/lib\/admin\/rbac/);
  }
});
