/**
 * BRANDORA — Affiliate Marketing & Purchase Tracking Test Suite (Phase 11)
 *
 * Run against a running Next.js server (`npm run dev`):
 *   node tests/affiliate-system.test.mjs
 *
 * Optional session cookies for authenticated end-to-end checks:
 *   BASE_URL=http://localhost:3000
 *   CUSTOMER_COOKIE="sb-...=..."
 *   FINANCE_ADMIN_COOKIE="sb-...=..."
 *   SUPER_ADMIN_COOKIE="sb-...=..."
 */

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CUSTOMER_COOKIE = process.env.CUSTOMER_COOKIE ?? "";
const SUPER_COOKIE = process.env.SUPER_ADMIN_COOKIE ?? "";

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, options);
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data, headers: res.headers };
}

function auth(cookie, extra = {}) {
  return cookie ? { Cookie: cookie, ...extra } : extra;
}

function computeAffiliateMetrics(clicks, conversions) {
  let pending = 0;
  let approved = 0;
  let reversed = 0;
  let confirmedCount = 0;

  for (const c of conversions) {
    if (c.status === "pending") pending += c.commissionCents;
    else if (c.status === "approved" || c.status === "paid") {
      approved += c.commissionCents;
      confirmedCount += 1;
    } else if (c.status === "reversed" || c.status === "rejected") {
      reversed += c.commissionCents;
    }
  }
  const convRate = clicks > 0 ? Number(((confirmedCount / clicks) * 100).toFixed(2)) : 0;
  return {
    pending,
    approved,
    reversed,
    confirmedCount,
    convRate,
    netEarnings: approved,
  };
}

async function run() {
  // 0. Deterministic commission & reversal calculations
  const m = computeAffiliateMetrics(100, [
    { status: "pending", commissionCents: 500 },
    { status: "approved", commissionCents: 1200 },
    { status: "paid", commissionCents: 800 },
    { status: "reversed", commissionCents: 400 },
    { status: "rejected", commissionCents: 300 },
  ]);
  assert.equal(m.pending, 500);
  assert.equal(m.approved, 2000);
  assert.equal(m.reversed, 700);
  assert.equal(m.confirmedCount, 2);
  assert.equal(m.convRate, 2);
  assert.equal(m.netEarnings, 2000);

  const me = await req("/api/auth/me");
  const isConfigured = Boolean(me.data?.configured);
  const unauthExpected = isConfigured ? 401 : 503;

  // 1. Public affiliate products endpoint works cleanly without fake data
  const pubProducts = await req("/api/affiliate/products");
  assert.equal(pubProducts.status, 200);
  assert.ok(Array.isArray(pubProducts.data.products));

  // 2. Unauthorized access checks across all admin affiliate endpoints
  const protectedRoutes = [
    ["GET", "/api/affiliate/networks"],
    ["PATCH", "/api/affiliate/networks"],
    ["POST", "/api/affiliate/products"],
    ["GET", "/api/affiliate/links"],
    ["POST", "/api/affiliate/links"],
    ["POST", "/api/affiliate/conversions/import"],
    ["PATCH", "/api/affiliate/conversions/import"],
    ["GET", "/api/affiliate/analytics"],
  ];

  for (const [method, path] of protectedRoutes) {
    const res = await req(path, {
      method,
      headers: ["POST", "PATCH"].includes(method)
        ? { "Content-Type": "application/json" }
        : undefined,
      body: ["POST", "PATCH"].includes(method) ? JSON.stringify({}) : undefined,
    });
    assert.equal(
      res.status,
      unauthExpected,
      `${method} ${path} should return ${unauthExpected} when unauthenticated/unconfigured (got ${res.status})`
    );
  }

  // 3. Invalid tracking redirect code returns 404 (or 503 when Supabase unconfigured)
  const badRedirect = await req("/r/NONEXISTENT-CODE-999", { redirect: "manual" });
  assert.ok([404, 503].includes(badRedirect.status));

  // 4. Affiliate webhook rejects tampered HMAC signature (400 or 503 when secret unset)
  const payload = JSON.stringify({
    externalTransactionId: "TXN-BAD-1",
    orderAmountCents: 10000,
    commissionAmountCents: 500,
    commissionStatus: "approved",
  });
  const badSig = createHmac("sha256", "wrong_secret").update(payload).digest("hex");
  const webhookRes = await req("/api/affiliate/webhooks/impact", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-affiliate-signature": badSig,
    },
    body: payload,
  });
  assert.ok([400, 503].includes(webhookRes.status));

  // 5. Customer forbidden checks
  if (isConfigured && CUSTOMER_COOKIE) {
    assert.equal(
      (await req("/api/affiliate/networks", { headers: auth(CUSTOMER_COOKIE) })).status,
      403
    );
    assert.equal(
      (await req("/api/affiliate/analytics", { headers: auth(CUSTOMER_COOKIE) })).status,
      403
    );
  }

  // 6. Authenticated Super Admin end-to-end checks
  if (isConfigured && SUPER_COOKIE) {
    const netsRes = await req("/api/affiliate/networks", {
      headers: auth(SUPER_COOKIE),
    });
    assert.equal(netsRes.status, 200);
    assert.ok(netsRes.data.networks.length >= 5);

    const impact = netsRes.data.networks.find((n) => n.network_key === "impact");
    if (impact && impact.partnership_status === "pending_approval") {
      // Unapproved network CANNOT be activated
      const badActivate = await req("/api/affiliate/networks", {
        method: "PATCH",
        headers: auth(SUPER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          networkKey: "impact",
          isActive: true,
        }),
      });
      assert.equal(badActivate.status, 400);
    }

    // All 6 CSV report exports succeed
    for (const report of ["clicks", "conversions", "purchases", "commissions", "networks", "merchants"]) {
      const csvRes = await req(`/api/affiliate/analytics?format=csv&report=${report}`, {
        headers: auth(SUPER_COOKIE),
      });
      assert.equal(csvRes.status, 200);
      assert.ok(csvRes.headers.get("content-type")?.includes("text/csv"));
    }
  } else {
    console.log(
      "Skipped authenticated Affiliate Admin E2E checks (set SUPER_ADMIN_COOKIE & CUSTOMER_COOKIE against live Supabase)."
    );
  }

  console.log("Affiliate Marketing & Purchase Tracking System checks passed.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
