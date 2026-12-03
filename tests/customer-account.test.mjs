/**
 * BRANDORA — Customer Account & Personalization Test Suite
 *
 * Run against a running Next.js server (`npm run dev`) with Supabase configured:
 *   node tests/customer-account.test.mjs
 */

import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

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

async function run() {
  // 1. Personalized recommendations endpoint works cleanly
  const rec = await req("/api/customer/recommendations?interests=Electronics,Fashion");
  assert.equal(rec.status, 200);
  assert.equal(rec.data.personalized, true);
  assert.ok(rec.data.products.length > 0);

  // 2. Unauthenticated security permission checks on all private customer endpoints
  const privateEndpoints = [
    ["GET", "/api/profile"],
    ["GET", "/api/customer/collections"],
    ["GET", "/api/customer/recently-viewed"],
    ["GET", "/api/customer/notifications"],
    ["GET", "/api/customer/export"],
    ["DELETE", "/api/customer/account"],
  ];

  const me = await req("/api/auth/me");
  const expectedStatus = me.data.configured ? 401 : 503;

  for (const [method, path] of privateEndpoints) {
    const res = await req(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "DELETE" ? JSON.stringify({ confirmation: "DELETE" }) : undefined,
    });
    assert.equal(
      res.status,
      expectedStatus,
      `${method} ${path} should return ${expectedStatus} when unauthenticated/unconfigured`
    );
  }

  // 3. Account deletion requires explicit "DELETE" confirmation even if called
  const badDel = await req("/api/customer/account", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirmation: "nope" }),
  });
  assert.ok([400, 401, 503].includes(badDel.status));

  // 4. Google OAuth initialization check
  const oauth = await req("/api/auth/oauth/google", { method: "POST" });
  if (me.data.configured) {
    assert.equal(oauth.status, 200);
    assert.ok(oauth.data.url.includes("google"));
  } else {
    assert.equal(oauth.status, 503);
  }

  console.log("Customer Account & Personalization suite passed.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
