/**
 * BRANDORA — Admin Control Center & RBAC Permissions Test Suite (Phase 10)
 *
 * Run against a running Next.js server (`npm run dev`):
 *   node tests/admin-control-center.test.mjs
 *
 * Optional session cookies for full role-matrix verification:
 *   BASE_URL=http://localhost:3000
 *   CUSTOMER_COOKIE="sb-...=..."
 *   BRAND_OWNER_COOKIE="sb-...=..."
 *   MODERATOR_COOKIE="sb-...=..."
 *   FINANCE_ADMIN_COOKIE="sb-...=..."
 *   SUPPORT_ADMIN_COOKIE="sb-...=..."
 *   SUPER_ADMIN_COOKIE="sb-...=..."
 */

import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CUSTOMER_COOKIE = process.env.CUSTOMER_COOKIE ?? "";
const OWNER_COOKIE = process.env.BRAND_OWNER_COOKIE ?? "";
const MODERATOR_COOKIE = process.env.MODERATOR_COOKIE ?? "";
const FINANCE_COOKIE = process.env.FINANCE_ADMIN_COOKIE ?? "";
const SUPPORT_COOKIE = process.env.SUPPORT_ADMIN_COOKIE ?? "";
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

async function run() {
  const me = await req("/api/auth/me");
  const isConfigured = Boolean(me.data?.configured);
  const unauthExpected = isConfigured ? 401 : 503;

  // 1. Unauthenticated requests to ALL Admin Control Center routes must fail (401/503)
  const adminEndpoints = [
    ["GET", "/api/admin/overview"],
    ["GET", "/api/admin/brands"],
    ["PATCH", "/api/admin/brands"],
    ["GET", "/api/admin/customers"],
    ["PATCH", "/api/admin/customers"],
    ["GET", "/api/admin/products"],
    ["PATCH", "/api/admin/products"],
    ["DELETE", "/api/admin/products?productId=00000000-0000-0000-0000-000000000000&reason=test"],
    ["GET", "/api/admin/content"],
    ["POST", "/api/admin/content"],
    ["GET", "/api/admin/financials"],
    ["GET", "/api/admin/reports/export?type=brands"],
    ["GET", "/api/admin/roles"],
    ["PATCH", "/api/admin/roles"],
    ["GET", "/api/admin/audit-logs"],
    ["POST", "/api/admin/approvals"],
  ];

  for (const [method, path] of adminEndpoints) {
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
      `${method} ${path} must reject unauthenticated calls with ${unauthExpected} (got ${res.status})`
    );
  }

  // 2. Customers cannot access any admin routes (403)
  if (isConfigured && CUSTOMER_COOKIE) {
    for (const [method, path] of adminEndpoints) {
      const res = await req(path, {
        method,
        headers: auth(
          CUSTOMER_COOKIE,
          ["POST", "PATCH"].includes(method)
            ? { "Content-Type": "application/json" }
            : undefined
        ),
        body: ["POST", "PATCH"].includes(method) ? JSON.stringify({}) : undefined,
      });
      assert.equal(
        res.status,
        403,
        `Customer must be forbidden (403) on ${method} ${path} (got ${res.status})`
      );
    }
  }

  // 3. Brand Owners cannot access any admin routes (403)
  if (isConfigured && OWNER_COOKIE) {
    for (const [method, path] of adminEndpoints) {
      const res = await req(path, {
        method,
        headers: auth(
          OWNER_COOKIE,
          ["POST", "PATCH"].includes(method)
            ? { "Content-Type": "application/json" }
            : undefined
        ),
        body: ["POST", "PATCH"].includes(method) ? JSON.stringify({}) : undefined,
      });
      assert.equal(
        res.status,
        403,
        `Brand Owner must be forbidden (403) on ${method} ${path} (got ${res.status})`
      );
    }
  }

  // 4. Granular Admin RBAC Matrix Verification
  if (isConfigured && MODERATOR_COOKIE) {
    // Moderators CANNOT access financial controls, refunds, plan prices, customer suspension, or role management
    assert.equal((await req("/api/admin/financials", { headers: auth(MODERATOR_COOKIE) })).status, 403);
    assert.equal((await req("/api/payments/refund", { method: "POST", headers: auth(MODERATOR_COOKIE, { "Content-Type": "application/json" }), body: JSON.stringify({}) })).status, 403);
    assert.equal((await req("/api/subscriptions/plans", { method: "PATCH", headers: auth(MODERATOR_COOKIE, { "Content-Type": "application/json" }), body: JSON.stringify({}) })).status, 403);
    assert.equal((await req("/api/admin/roles", { headers: auth(MODERATOR_COOKIE) })).status, 403);
    assert.equal((await req("/api/admin/reports/export?type=revenue", { headers: auth(MODERATOR_COOKIE) })).status, 403);

    // Moderators CAN read brands, products, operational CSV, and audit logs
    assert.equal((await req("/api/admin/brands", { headers: auth(MODERATOR_COOKIE) })).status, 200);
    assert.equal((await req("/api/admin/products", { headers: auth(MODERATOR_COOKIE) })).status, 200);
    assert.equal((await req("/api/admin/audit-logs", { headers: auth(MODERATOR_COOKIE) })).status, 200);
  }

  if (isConfigured && FINANCE_COOKIE) {
    // Finance Admins CANNOT approve brands, approve products, suspend customers, or assign roles
    assert.equal((await req("/api/admin/brands", { method: "PATCH", headers: auth(FINANCE_COOKIE, { "Content-Type": "application/json" }), body: JSON.stringify({ brandId: "00000000-0000-0000-0000-000000000000", action: "approve" }) })).status, 403);
    assert.equal((await req("/api/admin/products", { method: "PATCH", headers: auth(FINANCE_COOKIE, { "Content-Type": "application/json" }), body: JSON.stringify({ productId: "00000000-0000-0000-0000-000000000000", action: "approve" }) })).status, 403);
    assert.equal((await req("/api/admin/approvals", { method: "POST", headers: auth(FINANCE_COOKIE, { "Content-Type": "application/json" }), body: JSON.stringify({ entityType: "brand", id: "00000000-0000-0000-0000-000000000000", decision: "approved" }) })).status, 403);
    assert.equal((await req("/api/admin/roles", { headers: auth(FINANCE_COOKIE) })).status, 403);

    // Finance Admins CAN read financials and export revenue CSV
    assert.equal((await req("/api/admin/financials", { headers: auth(FINANCE_COOKIE) })).status, 200);
    const revCsv = await req("/api/admin/reports/export?type=revenue", { headers: auth(FINANCE_COOKIE) });
    assert.equal(revCsv.status, 200);
    assert.ok(revCsv.headers.get("content-type")?.includes("text/csv"));
  }

  if (isConfigured && SUPPORT_COOKIE) {
    // Support Admins CANNOT access financials or moderate brands
    assert.equal((await req("/api/admin/financials", { headers: auth(SUPPORT_COOKIE) })).status, 403);
    assert.equal((await req("/api/admin/brands", { method: "PATCH", headers: auth(SUPPORT_COOKIE, { "Content-Type": "application/json" }), body: JSON.stringify({}) })).status, 403);

    // Support Admins CAN read customers list (masked PII)
    assert.equal((await req("/api/admin/customers", { headers: auth(SUPPORT_COOKIE) })).status, 200);
  }

  // 5. Super Admin sensitive-action reason enforcement & audit log creation
  if (isConfigured && SUPER_COOKIE) {
    const ov = await req("/api/admin/overview", { headers: auth(SUPER_COOKIE) });
    assert.equal(ov.status, 200);
    assert.ok(typeof ov.data.kpis?.totalBrands === "number");

    const roles = await req("/api/admin/roles", { headers: auth(SUPER_COOKIE) });
    assert.equal(roles.status, 200);
    assert.ok(Array.isArray(roles.data.roleMatrix));
    assert.equal(roles.data.roleMatrix.length, 5);

    // Rejecting brand without reason must fail 400
    const missingReason = await req("/api/admin/brands", {
      method: "PATCH",
      headers: auth(SUPER_COOKIE, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        brandId: "00000000-0000-0000-0000-000000000000",
        action: "suspend",
        reason: "",
      }),
    });
    assert.equal(missingReason.status, 400);

    // Audit log query returns structured activity records
    const audit = await req("/api/admin/audit-logs", { headers: auth(SUPER_COOKIE) });
    assert.equal(audit.status, 200);
    assert.ok(Array.isArray(audit.data.logs));
  } else {
    console.log(
      "Skipped live cookie RBAC assertions (provide CUSTOMER_COOKIE, BRAND_OWNER_COOKIE, MODERATOR_COOKIE, FINANCE_ADMIN_COOKIE, SUPPORT_ADMIN_COOKIE, SUPER_ADMIN_COOKIE against live Supabase)."
    );
  }

  console.log("Admin Control Center & RBAC tests passed.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
