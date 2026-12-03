/**
 * BRANDORA — Brand Registration & Brand Owner Dashboard Test Suite (Phase 7)
 *
 * Run against a running Next.js server (`npm run dev`):
 *   node tests/brand-owner-system.test.mjs
 *
 * Optional environment variables for authenticated end-to-end checks:
 *   BASE_URL=http://localhost:3000
 *   BRAND_OWNER_COOKIE="sb-...=..."
 *   CUSTOMER_COOKIE="sb-...=..."
 *   ADMIN_COOKIE="sb-...=..."
 */

import assert from "node:assert/strict";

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
  return cookie
    ? { Cookie: cookie, ...extra }
    : extra;
}

async function run() {
  const me = await req("/api/auth/me");
  const isConfigured = Boolean(me.data?.configured);
  const unauthExpected = isConfigured ? 401 : 503;

  // 1. Access restrictions on unauthenticated requests across all Brand Owner & Admin routes
  const protectedRoutes = [
    ["GET", "/api/brands?mine=true"],
    ["POST", "/api/brands"],
    ["PATCH", "/api/brands/demo-brand"],
    ["POST", "/api/brands/demo-brand/verify"],
    ["POST", "/api/storage/upload"],
    ["POST", "/api/products"],
    ["PATCH", "/api/products/demo-product"],
    ["DELETE", "/api/products/demo-product"],
    ["GET", "/api/brand/analytics?brandId=00000000-0000-0000-0000-000000000000"],
    ["GET", "/api/brand/subscription?brandId=00000000-0000-0000-0000-000000000000"],
    ["POST", "/api/brand/subscription"],
    ["GET", "/api/brand/audit-logs?brandId=00000000-0000-0000-0000-000000000000"],
    ["GET", "/api/admin/overview"],
    ["POST", "/api/admin/approvals"],
  ];

  for (const [method, path] of protectedRoutes) {
    const res = await req(path, {
      method,
      headers: method === "POST" || method === "PATCH"
        ? { "Content-Type": "application/json" }
        : undefined,
      body: method === "POST" || method === "PATCH" ? JSON.stringify({}) : undefined,
    });
    assert.equal(
      res.status,
      unauthExpected,
      `${method} ${path} should return ${unauthExpected} when unauthenticated/unconfigured (got ${res.status})`
    );
  }

  // 2. Customer role restriction checks (when CUSTOMER_COOKIE is provided)
  if (isConfigured && CUSTOMER_COOKIE) {
    const createBrandDenied = await req("/api/brands", {
      method: "POST",
      headers: authHeaders(CUSTOMER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Unauthorized Brand",
        country: "Germany",
        officialUrl: "https://example.com",
      }),
    });
    assert.equal(createBrandDenied.status, 403, "Customer must be forbidden from creating a brand");

    const adminDenied = await req("/api/admin/approvals", {
      method: "POST",
      headers: authHeaders(CUSTOMER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({ entityType: "brand", id: "00000000-0000-0000-0000-000000000000", decision: "approved" }),
    });
    assert.equal(adminDenied.status, 403, "Customer must be forbidden from admin approvals");
  }

  // 3. Authenticated Brand Registration, Upload, Verification, Products, Analytics, Subscriptions, and Admin Workflow
  if (isConfigured && OWNER_COOKIE) {
    // 3a. Validation rejects invalid official URL & business email
    const badBrand = await req("/api/brands", {
      method: "POST",
      headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: "Test Brand Validation",
        country: "Switzerland",
        officialUrl: "not-a-valid-url",
        businessEmail: "invalid-email",
      }),
    });
    assert.equal(badBrand.status, 400);

    // 3b. Categories lookup
    const catRes = await req("/api/categories");
    assert.equal(catRes.status, 200);
    const categoryId = catRes.data?.categories?.[0]?.id;

    // 3c. Create draft brand
    const brandName = `Brandora QA ${Date.now()}`;
    const createBrand = await req("/api/brands", {
      method: "POST",
      headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        name: brandName,
        country: "Switzerland",
        officialUrl: "https://example.com",
        businessEmail: "team@example.com",
        contactPerson: "QA Owner",
        contactPhone: "+41 44 000 00 00",
        tagline: "Precision QA Testing",
        description: "End-to-end verified test brand record.",
        socialLinks: { linkedin: "https://linkedin.com/company/example" },
        categoryIds: categoryId ? [categoryId] : [],
        submitStatus: "draft",
      }),
    });
    assert.equal(createBrand.status, 201, `Draft brand creation failed: ${JSON.stringify(createBrand.data)}`);
    const brand = createBrand.data.brand;
    assert.equal(brand.approval_status, "draft");
    assert.equal(brand.is_verified, false);

    // 3d. File upload validation (reject unsupported MIME type)
    const badForm = new FormData();
    badForm.append("bucket", "brand-logos");
    badForm.append("brandId", brand.id);
    badForm.append("file", new Blob(["hello"], { type: "application/x-msdownload" }), "bad.exe");
    const badUpload = await req("/api/storage/upload", {
      method: "POST",
      headers: authHeaders(OWNER_COOKIE),
      body: badForm,
    });
    assert.equal(badUpload.status, 400);

    // 3e. Submit for review & domain verification
    const submitPatch = await req(`/api/brands/${brand.slug}`, {
      method: "PATCH",
      headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({ submitForReview: true }),
    });
    assert.equal(submitPatch.status, 200);
    assert.equal(submitPatch.data.brand.approval_status, "submitted");

    const verifyReq = await req(`/api/brands/${brand.slug}/verify`, {
      method: "POST",
      headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        verificationMethod: "email",
        businessEmail: "team@example.com",
      }),
    });
    assert.ok([200, 201].includes(verifyReq.status));

    // 3f. Owner cannot call admin approval endpoint
    const ownerAdminAttempt = await req("/api/admin/approvals", {
      method: "POST",
      headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({ entityType: "brand", id: brand.id, decision: "approved" }),
    });
    assert.equal(ownerAdminAttempt.status, 403);

    // 3g. Product creation & publish gate while brand is not approved
    if (categoryId) {
      const createProd = await req("/api/products", {
        method: "POST",
        headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          brandId: brand.id,
          categoryId,
          title: "QA Chronograph",
          description: "Verified test product.",
          price: 499,
          currency: "USD",
          officialStoreUrl: "https://example.com/chronograph",
          availability: "in_stock",
          listingStatus: "draft",
        }),
      });
      assert.equal(createProd.status, 201);
      const product = createProd.data.product;

      const publishBlocked = await req(`/api/products/${product.slug}`, {
        method: "PATCH",
        headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
        body: JSON.stringify({ listingStatus: "published" }),
      });
      assert.equal(
        publishBlocked.status,
        403,
        "Unapproved brand must not be allowed to publish products"
      );

      // Clean up test product
      const delProd = await req(`/api/products/${product.slug}`, {
        method: "DELETE",
        headers: authHeaders(OWNER_COOKIE),
      });
      assert.equal(delProd.status, 200);
    }

    // 3h. Real DB analytics + Free plan CSV export gate
    const analytics = await req(`/api/brand/analytics?brandId=${brand.id}&range=30d`, {
      headers: authHeaders(OWNER_COOKIE),
    });
    assert.equal(analytics.status, 200);
    assert.ok(typeof analytics.data.totals?.brandProfileViews === "number");

    const freeCsvGate = await req(`/api/brand/analytics?brandId=${brand.id}&range=30d&format=csv`, {
      headers: authHeaders(OWNER_COOKIE),
    });
    assert.equal(freeCsvGate.status, 403, "Free tier cannot export Pro CSV analytics");

    // 3i. Subscription check: Pro checkout must return 202 pending_payment and NEVER activate Pro prematurely
    const subGet = await req(`/api/brand/subscription?brandId=${brand.id}`, {
      headers: authHeaders(OWNER_COOKIE),
    });
    assert.equal(subGet.status, 200);
    assert.equal(subGet.data.subscription.plan, "free");
    assert.equal(subGet.data.subscription.productLimit, 10);

    const subUpgrade = await req("/api/brand/subscription", {
      method: "POST",
      headers: authHeaders(OWNER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({ brandId: brand.id, billingCycle: "monthly" }),
    });
    assert.equal(subUpgrade.status, 202);
    assert.equal(subUpgrade.data.status, "pending_payment");

    // 3j. Audit logs present for owner
    const logs = await req(`/api/brand/audit-logs?brandId=${brand.id}`, {
      headers: authHeaders(OWNER_COOKIE),
    });
    assert.equal(logs.status, 200);
    assert.ok(Array.isArray(logs.data.logs));

    // 3k. Admin workflow check if ADMIN_COOKIE is provided
    if (ADMIN_COOKIE) {
      for (const decision of ["under_review", "approved", "suspended"]) {
        const res = await req("/api/admin/approvals", {
          method: "POST",
          headers: authHeaders(ADMIN_COOKIE, { "Content-Type": "application/json" }),
          body: JSON.stringify({
            entityType: "brand",
            id: brand.id,
            decision,
            reason: `QA workflow check: ${decision}`,
          }),
        });
        assert.equal(res.status, 200);
        assert.equal(res.data.updated.approval_status, decision);
      }
    }
  } else {
    console.log(
      "Skipped authenticated Brand Owner flow checks (set BRAND_OWNER_COOKIE & ADMIN_COOKIE against live Supabase to run)."
    );
  }

  console.log("Brand Registration & Brand Owner System checks passed.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
