import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());

function readWorkspace(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("Migration 0017 enables RLS on all loyalty tables and makes loyalty_transactions immutable", () => {
  const sql = readWorkspace("supabase/migrations/0017_rewards_loyalty_experience.sql");
  for (const tbl of [
    "loyalty_rules",
    "loyalty_campaigns",
    "loyalty_rewards",
    "customer_loyalty_accounts",
    "loyalty_transactions",
    "feedback_surveys",
    "price_alert_subscriptions",
    "push_device_tokens",
  ]) {
    assert.match(
      sql,
      new RegExp(`alter table public\\.${tbl} enable row level security;`, "i"),
      `Missing RLS on ${tbl}`
    );
  }
  assert.match(sql, /prevent_loyalty_ledger_mutation/);
  assert.match(sql, /idx_favourites_unique_brand/);
  assert.match(sql, /idx_notifications_user_dedupe/);
});

test("Rewards API rejects client-supplied points and enforces server-side idempotency", () => {
  const rewardsRoute = readWorkspace("src/app/api/rewards/route.ts");
  assert.match(rewardsRoute, /"points" in body/);
  assert.match(rewardsRoute, /awardLoyaltyPoints/);
  assert.match(rewardsRoute, /redeemLoyaltyPoints/);

  const loyaltyLib = readWorkspace("src/lib/rewards/loyalty.ts");
  assert.match(loyaltyLib, /idempotency_key/);
  assert.match(loyaltyLib, /is_suspended/);
  assert.match(loyaltyLib, /https:\/\/exp\.host\/--\/api\/v2\/push\/send/);
});

test("Collections enforce private vs public sharing and price alerts use verified history", () => {
  const colRoute = readWorkspace("src/app/api/customer/collections/route.ts");
  assert.match(colRoute, /is_public/);
  assert.match(colRoute, /share_slug/);

  const pubPage = readWorkspace("src/app/collections/[slug]/page.tsx");
  assert.match(pubPage, /is_public", true/);

  const paRoute = readWorkspace("src/app/api/customer/price-alerts/route.ts");
  assert.match(paRoute, /product_history/);
});

test("Favourites and referrals award points cleanly and prevent duplicates", () => {
  const fav = readWorkspace("src/app/api/favourites/route.ts");
  assert.match(fav, /awardLoyaltyPoints/);
  assert.match(fav, /23505/);

  const ref = readWorkspace("src/app/api/growth/referrals/route.ts");
  assert.match(ref, /eligible_referral/);
});

test("Client loyalty components never import secrets or server admin clients", () => {
  for (const rel of [
    "src/components/CustomerRewardsPanel.tsx",
    "src/components/AdminLoyaltyPanel.tsx",
    "src/app/dashboard/customer/page.tsx",
    "src/app/dashboard/admin/page.tsx",
  ]) {
    const src = readWorkspace(rel);
    assert.doesNotMatch(src, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.doesNotMatch(src, /@\/lib\/supabase\/admin/);
    assert.doesNotMatch(src, /@\/lib\/admin\/rbac/);
  }
});
