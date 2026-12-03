/**
 * BRANDORA — End-to-End Backend API Integration Test Suite
 *
 * Prerequisites:
 * 1. Running Next.js server (`npm run dev`) connected to a configured Supabase project.
 * 2. Environment variables: BASE_URL (default http://localhost:3000),
 *    TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD (optional for admin approval test).
 *
 * Run: node tests/api-integration.mjs
 */

import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, options);
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, data: json };
}

async function run() {
  console.log("Running BRANDORA API integration tests against", BASE);

  // 1. Auth session check
  const me = await req("/api/auth/me");
  assert.equal(me.status, 200);
  if (!me.data.configured) {
    console.log("Supabase not configured in .env.local — verifying 503 guards...");
    const regGuard = await req("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@b.com", password: "password123", fullName: "Test" }),
    });
    assert.equal(regGuard.status, 503);
    console.log("503 configuration guards verified.");
    return;
  }

  // 2. Unauthorized access checks
  const unauthBrand = await req("/api/brands", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Test Brand", country: "USA", officialUrl: "https://example.com" }),
  });
  assert.equal(unauthBrand.status, 401, "Unauthenticated POST /api/brands must return 401");

  const unauthAdmin = await req("/api/admin/overview");
  assert.equal(unauthAdmin.status, 401, "Unauthenticated GET /api/admin/overview must return 401");

  // 3. Customer registration + login + role escalation prevention
  const email = `customer-${Date.now()}@example.com`;
  const password = "StrongPassword123!";
  const reg = await req("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      fullName: "Test Customer",
      accountType: "admin", // Attempted privilege escalation must be ignored
    }),
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.role, "customer", "Client cannot self-register as admin");

  console.log("All executed integration assertions passed.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
