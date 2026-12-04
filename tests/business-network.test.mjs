import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());

function readWorkspace(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("Migration 0015 creates all 9 B2B tables with RLS enabled and seeds 10 categories", () => {
  const sql = readWorkspace("supabase/migrations/0015_business_network.sql");
  for (const tbl of [
    "business_categories",
    "business_profiles",
    "business_products",
    "business_verification_requests",
    "wholesale_enquiries",
    "business_conversations",
    "business_messages",
    "b2b_partnership_opportunities",
    "business_reports",
  ]) {
    assert.match(
      sql,
      new RegExp(`alter table public\\.${tbl} enable row level security;`, "i"),
      `Missing RLS on ${tbl}`
    );
  }

  for (const slug of [
    "manufacturers",
    "suppliers",
    "wholesalers",
    "distributors",
    "retailers",
    "importers",
    "exporters",
    "private-label-manufacturers",
    "packaging-companies",
    "logistics-providers",
  ]) {
    assert.match(sql, new RegExp(`'${slug}'`), `Missing B2B category seed: ${slug}`);
  }
});

test("Wholesale enquiry statuses and opportunity types match specification", () => {
  const net = readWorkspace("src/lib/b2b/network.ts");
  for (const st of [
    "new",
    "contacted",
    "negotiating",
    "quotation_sent",
    "accepted",
    "rejected",
    "completed",
  ]) {
    assert.match(net, new RegExp(`"${st}"`));
  }
  for (const op of [
    "distributor",
    "manufacturing",
    "wholesale",
    "retail",
    "private_label",
    "international_expansion",
  ]) {
    assert.match(net, new RegExp(`"${op}"`));
  }
});

test("B2B messaging enforces participant authorization, block rules, rate limiting, and notifications", () => {
  const msgRoute = readWorkspace("src/app/api/b2b/messages/route.ts");
  assert.match(msgRoute, /participant_one_id !== session\.userId && conv\.participant_two_id !== session\.userId/);
  assert.match(msgRoute, /is_blocked/);
  assert.match(msgRoute, /checkPublicRateLimit/);
  assert.match(msgRoute, /dispatchNotification/);

  const uploadRoute = readWorkspace("src/app/api/b2b/upload/route.ts");
  assert.match(uploadRoute, /validateUploadedFileSignature/);
  assert.match(uploadRoute, /b2b-attachments/);
});

test("Admin B2B moderation enforces RBAC permissions and immutable audit logging", () => {
  const adminB2b = readWorkspace("src/app/api/admin/b2b/route.ts");
  assert.match(adminB2b, /requireAdminPermission/);
  assert.match(adminB2b, /writeAdminAuditLog/);
  assert.match(adminB2b, /suspiciousActivity/);
});

test("B2B client components never import secrets or server admin helpers", () => {
  for (const rel of [
    "src/app/business-network/page.tsx",
    "src/app/business-network/opportunities/page.tsx",
    "src/components/BusinessDetailActions.tsx",
    "src/app/dashboard/business/page.tsx",
    "src/components/AdminB2bPanel.tsx",
  ]) {
    const src = readWorkspace(rel);
    assert.doesNotMatch(src, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.doesNotMatch(src, /@\/lib\/supabase\/admin/);
    assert.doesNotMatch(src, /@\/lib\/admin\/rbac/);
  }
});
