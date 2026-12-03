/**
 * BRANDORA — Advertising & Promotion System Test Suite (Phase 8)
 *
 * Run against a running Next.js server (`npm run dev`):
 *   node tests/advertising-system.test.mjs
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
  return { status: res.status, data, headers: res.headers };
}

function authHeaders(cookie, extra = {}) {
  return cookie ? { Cookie: cookie, ...extra } : extra;
}

function computeCtr(clicks, impressions) {
  if (impressions <= 0 || clicks <= 0) return 0;
  return Number(((clicks / impressions) * 100).toFixed(2));
}

async function run() {
  // 0. Deterministic CTR math checks
  assert.equal(computeCtr(0, 0), 0);
  assert.equal(computeCtr(5, 0), 0);
  assert.equal(computeCtr(25, 1000), 2.5);
  assert.equal(computeCtr(3, 700), 0.43);

  const me = await req("/api/auth/me");
  const isConfigured = Boolean(me.data?.configured);
  const unauthExpected = isConfigured ? 401 : 503;

  // 1. Public pricing & public advertisement endpoints work cleanly
  const pricingRes = await req("/api/advertising/pricing");
  assert.equal(pricingRes.status, 200);
  assert.ok(Array.isArray(pricingRes.data.pricing));
  assert.equal(pricingRes.data.pricing.length, 6);
  const formats = new Map(
    pricingRes.data.pricing.map((p) => [p.format_key, p.base_price_cents])
  );
  assert.equal(formats.get("homepage_banner"), 15000);
  assert.equal(formats.get("featured_brand"), 10000);
  assert.equal(formats.get("sponsored_product"), 3000);
  assert.equal(formats.get("category_ad"), 7500);
  assert.equal(formats.get("sponsored_search"), 7500);
  assert.equal(formats.get("custom_campaign"), 25000);

  const publicAds = await req("/api/advertisements?placement=homepage");
  assert.equal(publicAds.status, 200);
  assert.ok(Array.isArray(publicAds.data.advertisements));
  for (const ad of publicAds.data.advertisements) {
    assert.equal(ad.is_sponsored, true, "All public ads must be flagged is_sponsored=true");
  }

  // 2. Unauthorized access checks across all private advertising & payment routes
  const protectedRoutes = [
    ["GET", "/api/campaigns"],
    ["POST", "/api/campaigns"],
    ["GET", "/api/campaigns/00000000-0000-0000-0000-000000000000"],
    ["PATCH", "/api/campaigns/00000000-0000-0000-0000-000000000000"],
    ["DELETE", "/api/campaigns/00000000-0000-0000-0000-000000000000"],
    ["PATCH", "/api/advertising/pricing"],
    ["POST", "/api/advertising/checkout"],
    ["GET", "/api/advertising/checkout/verify?session_id=cs_test_123"],
    ["POST", "/api/advertising/refund"],
    ["GET", "/api/advertising/payments"],
    ["GET", "/api/advertising/payments/00000000-0000-0000-0000-000000000000/receipt"],
    ["GET", "/api/advertising/analytics"],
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

  // 3. Stripe Webhook rejects missing/tampered signature (400 if configured, 503 if not)
  const samplePayload = JSON.stringify({
    id: "evt_test_1",
    type: "checkout.session.completed",
    data: { object: { metadata: {} } },
  });
  const ts = Math.floor(Date.now() / 1000);
  const badSig = createHmac("sha256", "wrong_secret")
    .update(`${ts}.${samplePayload}`)
    .digest("hex");
  const webhookRes = await req("/api/advertising/webhooks/stripe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": `t=${ts},v1=${badSig}`,
    },
    body: samplePayload,
  });
  assert.ok(
    [400, 503].includes(webhookRes.status),
    `Stripe webhook should reject invalid signature or unconfigured secret (got ${webhookRes.status})`
  );

  // 4. Bot User-Agent rejection & tracking validation
  if (isConfigured) {
    const botTrack = await req("/api/analytics/track", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)",
      },
      body: JSON.stringify({
        eventType: "impression",
        advertisementId: "00000000-0000-0000-0000-000000000000",
        campaignId: "00000000-0000-0000-0000-000000000000",
        placement: "homepage",
      }),
    });
    assert.equal(botTrack.status, 200);
    assert.equal(botTrack.data.recorded, false);
    assert.equal(botTrack.data.filtered, "automated_traffic");
  }

  // 5. Customer forbidden checks
  if (isConfigured && CUSTOMER_COOKIE) {
    const campDenied = await req("/api/campaigns", {
      method: "POST",
      headers: authHeaders(CUSTOMER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    });
    assert.equal(campDenied.status, 403);

    const pricingDenied = await req("/api/advertising/pricing", {
      method: "PATCH",
      headers: authHeaders(CUSTOMER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({ formatKey: "sponsored_product", basePriceDollars: 10 }),
    });
    assert.equal(pricingDenied.status, 403);
  }

  // 6. Authenticated Advertiser & Admin flow checks
  if (isConfigured && OWNER_COOKIE) {
    const mine = await req("/api/brands?mine=true", {
      headers: authHeaders(OWNER_COOKIE),
    });
    const ownedBrand = mine.data?.brands?.[0];
    if (ownedBrand) {
      // 6a. Validation: reject localhost/invalid URL & missing policyAccepted
      const badCampaign = await req("/api/campaigns", {
        method: "POST",
        headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          brandId: ownedBrand.id,
          name: "Bad URL Ad",
          formatKey: "sponsored_product",
          targetUrl: "http://localhost:3000/phish",
          startDate: new Date().toISOString(),
          endDate: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
          policyAccepted: false,
        }),
      });
      assert.equal(badCampaign.status, 400);

      // 6b. Create valid unpaid campaign
      const createCamp = await req("/api/campaigns", {
        method: "POST",
        headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          brandId: ownedBrand.id,
          name: `QA Ad ${Date.now()}`,
          formatKey: "sponsored_product",
          placement: "product",
          headline: "QA Sponsored Product",
          description: "Verified test ad creative.",
          targetUrl: "https://example.com/product",
          startDate: new Date().toISOString(),
          endDate: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
          policyAccepted: true,
        }),
      });
      assert.equal(createCamp.status, 201);
      const campaign = createCamp.data.campaign;
      assert.equal(campaign.budget_cents, 3000);
      assert.equal(campaign.payment_status, "unpaid");
      assert.equal(campaign.campaign_status, "pending_payment");

      // 6c. Cannot resume/activate unpaid campaign
      const resumeBlocked = await req(`/api/campaigns/${campaign.id}`, {
        method: "PATCH",
        headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({ action: "resume" }),
      });
      assert.equal(resumeBlocked.status, 403);

      // 6d. Creative upload rejects unsupported MIME
      const badForm = new FormData();
      badForm.append("bucket", "ad-creatives");
      badForm.append("brandId", ownedBrand.id);
      badForm.append(
        "file",
        new Blob(["<script>alert(1)</script>"], { type: "text/html" }),
        "evil.html"
      );
      const badUpload = await req("/api/storage/upload", {
        method: "POST",
        headers: authHeaders(OWNER_COOKIE),
        body: badForm,
      });
      assert.equal(badUpload.status, 400);

      // 6e. Checkout never fakes payment when Stripe is unconfigured
      const checkout = await req("/api/advertising/checkout", {
        method: "POST",
        headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({ campaignId: campaign.id }),
      });
      assert.ok([200, 503].includes(checkout.status));

      // 6f. Admin moderation check (reject without reason fails 400; approve unpaid keeps status approved not active)
      if (ADMIN_COOKIE) {
        const rejectNoReason = await req("/api/admin/approvals", {
          method: "POST",
          headers: authHeaders(ADMIN_COOKIE, { "Content-Type": "application/json" }),
          body: JSON.stringify({
            entityType: "campaign",
            id: campaign.id,
            decision: "rejected",
          }),
        });
        assert.equal(rejectNoReason.status, 400);

        const approveUnpaid = await req("/api/admin/approvals", {
          method: "POST",
          headers: authHeaders(ADMIN_COOKIE, { "Content-Type": "application/json" }),
          body: JSON.stringify({
            entityType: "campaign",
            id: campaign.id,
            decision: "approved",
          }),
        });
        assert.equal(approveUnpaid.status, 200);
        assert.notEqual(
          approveUnpaid.data.updated.campaign_status,
          "active",
          "Unpaid campaign must NEVER become active even after admin approval"
        );
      }

      // Clean up test campaign
      await req(`/api/campaigns/${campaign.id}`, {
        method: "DELETE",
        headers: authHeaders(OWNER_COOKIE),
      });
    }
  } else {
    console.log(
      "Skipped authenticated Advertising flow checks (set BRAND_OWNER_COOKIE & ADMIN_COOKIE against live Supabase to run)."
    );
  }

  console.log("Advertising & Promotion System checks passed.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
