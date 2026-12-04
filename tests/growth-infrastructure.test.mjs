import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());

function readWorkspace(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("Migration 0013 enables RLS on all growth tables and prevents self-referrals", () => {
  const sql = readWorkspace("supabase/migrations/0013_growth_infrastructure.sql");
  for (const tbl of [
    "referral_configs",
    "referral_codes",
    "referral_events",
    "partnership_applications",
    "growth_experiments",
    "growth_attribution_events",
    "email_templates",
    "email_dispatches",
  ]) {
    assert.match(
      sql,
      new RegExp(`alter table public\\.${tbl} enable row level security;`, "i"),
      `Missing RLS on ${tbl}`
    );
  }
  assert.match(sql, /check \(referrer_id <> referred_user_id\)/i);
});

test("Referral API enforces self-referral block, rate limit, and fingerprint fraud checks", () => {
  const route = readWorkspace("src/app/api/growth/referrals/route.ts");
  assert.match(route, /checkPublicRateLimit/);
  assert.match(route, /codeRow\.owner_id === session\.userId/);
  assert.match(route, /rejected_fraud/);
  assert.match(route, /requireAdminPermission/);
});

test("Partnerships API validates safe external URLs, rate limits public submissions, and audits decisions", () => {
  const route = readWorkspace("src/app/api/growth/partnerships/route.ts");
  assert.match(route, /checkPublicRateLimit/);
  assert.match(route, /validateSafeExternalUrl/);
  assert.match(route, /writeAdminAuditLog/);
});

test("Email API enforces consent gating and one-click token unsubscribe", () => {
  const route = readWorkspace("src/app/api/growth/emails/route.ts");
  assert.match(route, /consent_granted/);
  assert.match(route, /unsubscribed_at/);
  assert.match(route, /buildUnsubscribeUrl/);
});

test("All 5 customer acquisition pages, brand acquisition page, and referral dashboard exist", () => {
  const core = readWorkspace("src/lib/growth/core.ts");
  for (const slug of [
    "fashion-discovery",
    "electronics-discovery",
    "beauty-discovery",
    "lifestyle-discovery",
    "global-brand-discovery",
  ]) {
    assert.match(core, new RegExp(`"${slug}"`));
  }
  for (const page of [
    "src/app/join/page.tsx",
    "src/app/partnerships/page.tsx",
    "src/app/explore/[slug]/page.tsx",
    "src/app/dashboard/referrals/page.tsx",
    "src/app/unsubscribe/page.tsx",
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, page)), `Missing ${page}`);
  }
});

test("Client growth components never leak secrets or server admin helpers", () => {
  for (const rel of [
    "src/components/AdminGrowthPanel.tsx",
    "src/components/PartnershipForm.tsx",
    "src/components/SocialShareBar.tsx",
    "src/components/LocaleCurrencySelector.tsx",
    "src/components/GrowthAttributionBeacon.tsx",
    "src/app/dashboard/referrals/page.tsx",
    "src/app/unsubscribe/page.tsx",
  ]) {
    const src = readWorkspace(rel);
    assert.doesNotMatch(src, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.doesNotMatch(src, /@\/lib\/supabase\/admin/);
    assert.doesNotMatch(src, /@\/lib\/admin\/rbac/);
  }
});
