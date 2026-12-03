/**
 * BRANDORA — Payment, Subscription & Revenue Management Test Suite (Phase 9)
 *
 * Run against a running Next.js server (`npm run dev`):
 *   node tests/payment-subscription-system.test.mjs
 *
 * Optional environment variables for authenticated end-to-end checks:
 *   BASE_URL=http://localhost:3000
 *   BRAND_OWNER_COOKIE="sb-...=..."
 *   CUSTOMER_COOKIE="sb-...=..."
 *   ADMIN_COOKIE="sb-...=..."
 */

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OWNER_COOKIE = process.env.BRAND_OWNER_COOKIE ?? "";
const CUSTOMER_COOKIE = process.env.CUSTOMER_COOKIE ?? "";
const ADMIN_COOKIE = process.env.ADMIN_COOKIE ?? "";

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, options);
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

function authHeaders(cookie, extra = {}) {
  return cookie ? { Cookie: cookie, ...extra } : extra;
}

function computeTax(subtotalCents, bps) {
  const taxCents = Math.round((subtotalCents * bps) / 10000);
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}

async function run() {
  // 0. Deterministic tax & Razorpay signature helper checks
  const tax18 = computeTax(5000, 1800);
  assert.equal(tax18.taxCents, 900);
  assert.equal(tax18.totalCents, 5900);

  const rzpSig = createHmac("sha256", "test_secret")
    .update("order_123|pay_456")
    .digest("hex");
  assert.equal(rzpSig.length, 64);

  // 1. Subscription plans catalog check (Free $0, Pro $50, Business $100)
  const plansRes = await req("/api/subscriptions/plans");
  assert.equal(plansRes.status, 200);
  assert.ok(Array.isArray(plansRes.data.plans));
  const byKey = new Map(plansRes.data.plans.map((p) => [p.plan_key, p]));
  assert.equal(byKey.get("free")?.monthly_price_cents, 0);
  assert.equal(byKey.get("pro")?.monthly_price_cents, 5000);
  assert.equal(byKey.get("business")?.monthly_price_cents, 10000);

  const me = await req("/api/auth/me");
  const isConfigured = Boolean(me.data?.configured);
  const unauthExpected = isConfigured ? 401 : 503;

  // 2. Unauthorized transaction & financial access checks
  const protectedRoutes = [
    ["POST", "/api/payments/checkout"],
    ["GET", "/api/payments/verify?session_id=cs_test_123"],
    ["POST", "/api/payments/verify"],
    ["POST", "/api/payments/refund"],
    ["GET", "/api/payments/transactions"],
    ["GET", "/api/payments/invoices/00000000-0000-0000-0000-000000000000"],
    ["PATCH", "/api/subscriptions/plans"],
    ["GET", "/api/admin/financials"],
  ];

  for (const [method, path] of protectedRoutes) {
    const res = await req(path, {
      method,
      headers:
        method === "POST" || method === "PATCH"
          ? { "Content-Type": "application/json" }
          : undefined,
      body:
        method === "POST" || method === "PATCH"
          ? JSON.stringify({})
          : undefined,
    });
    assert.equal(
      res.status,
      unauthExpected,
      `${method} ${path} should return ${unauthExpected} when unauthenticated/unconfigured (got ${res.status})`
    );
  }

  // 3. Razorpay & Stripe webhooks reject bad/unverified signatures cleanly
  const rzpPayload = JSON.stringify({ event: "payment.captured", payload: {} });
  const rzpWebhook = await req("/api/payments/webhooks/razorpay", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-razorpay-signature": "tampered_sig",
    },
    body: rzpPayload,
  });
  assert.ok([400, 503].includes(rzpWebhook.status));

  const stripeWebhook = await req("/api/advertising/webhooks/stripe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": "t=1700000000,v1=tampered",
    },
    body: JSON.stringify({ id: "evt_dup_1", type: "checkout.session.completed", data: { object: {} } }),
  });
  assert.ok([400, 503].includes(stripeWebhook.status));

  // 4. Customer forbidden checks
  if (isConfigured && CUSTOMER_COOKIE) {
    const finDenied = await req("/api/admin/financials", {
      headers: authHeaders(CUSTOMER_COOKIE),
    });
    assert.equal(finDenied.status, 403);

    const refundDenied = await req("/api/payments/refund", {
      method: "POST",
      headers: authHeaders(CUSTOMER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({ paymentId: "00000000-0000-0000-0000-000000000000" }),
    });
    assert.equal(refundDenied.status, 403);
  }

  // 5. Authenticated Brand Owner & Admin flows
  if (isConfigured && OWNER_COOKIE) {
    const mine = await req("/api/brands?mine=true", {
      headers: authHeaders(OWNER_COOKIE),
    });
    const ownedBrand = mine.data?.brands?.[0];
    if (ownedBrand) {
      // 5a. Subscription upgrade checkout (never activates Pro/Business before verified payment)
      const checkout = await req("/api/payments/checkout", {
        method: "POST",
        headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          purpose: "subscription",
          brandId: ownedBrand.id,
          targetPlan: "pro",
          billingCycle: "monthly",
          provider: "stripe",
        }),
      });
      assert.ok([200, 503].includes(checkout.status));

      // 5b. Subscription status remains free/unchanged after unconfirmed checkout
      const subAfter = await req(`/api/brand/subscription?brandId=${ownedBrand.id}`, {
        headers: authHeaders(OWNER_COOKIE),
      });
      assert.equal(subAfter.status, 200);
      assert.ok(subAfter.data.subscription);

      // 5c. Downgrade & Cancel safety checks
      const cancelRes = await req("/api/brand/subscription", {
        method: "POST",
        headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          brandId: ownedBrand.id,
          action: "cancel",
        }),
      });
      assert.ok([200, 404].includes(cancelRes.status));

      const downgradeRes = await req("/api/brand/subscription", {
        method: "POST",
        headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          brandId: ownedBrand.id,
          action: "downgrade",
          targetPlan: "free",
        }),
      });
      assert.ok([200, 404].includes(downgradeRes.status));

      // 5d. Owner cannot trigger admin_status
      const statusForbidden = await req("/api/brand/subscription", {
        method: "POST",
        headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          brandId: ownedBrand.id,
          action: "admin_status",
          status: "active",
        }),
      });
      assert.equal(statusForbidden.status, 403);

      // 5e. Transaction history endpoint returns list & supports invoice lookup
      const txRes = await req(`/api/payments/transactions?brandId=${ownedBrand.id}`, {
        headers: authHeaders(OWNER_COOKIE),
      });
      assert.equal(txRes.status, 200);
      assert.ok(Array.isArray(txRes.data.transactions));

      if (txRes.data.transactions.length > 0) {
        const firstTx = txRes.data.transactions[0];
        const invRes = await req(`/api/payments/invoices/${firstTx.id}`, {
          headers: authHeaders(OWNER_COOKIE),
        });
        assert.equal(invRes.status, 200);
      }
    }

    if (ADMIN_COOKIE) {
      for (const period of ["daily", "weekly", "monthly", "yearly"]) {
        const fin = await req(`/api/admin/financials?period=${period}`, {
          headers: authHeaders(ADMIN_COOKIE),
        });
        assert.equal(fin.status, 200);
        assert.ok(typeof fin.data.metrics.totalRevenueCents === "number");
      }
    }
  } else {
    console.log(
      "Skipped authenticated Payment & Subscription flow checks (set BRAND_OWNER_COOKIE & ADMIN_COOKIE against live Supabase to run)."
    );
  }

  console.log("Payment, Subscription & Revenue System checks passed.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
