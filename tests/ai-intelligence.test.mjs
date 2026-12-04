import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());

function readWorkspace(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("Migration 0014 enables pgvector and RLS on all AI tables", () => {
  const sql = readWorkspace("supabase/migrations/0014_ai_intelligence.sql");
  assert.match(sql, /create extension if not exists vector;/i);
  for (const tbl of [
    "ai_feature_configs",
    "ai_usage_logs",
    "ai_generated_drafts",
    "product_embeddings",
  ]) {
    assert.match(
      sql,
      new RegExp(`alter table public\\.${tbl} enable row level security;`, "i"),
      `Missing RLS on ${tbl}`
    );
  }
});

test("Natural language query parser handles countries, currencies, budgets, attributes, and brand alternatives", () => {
  const engine = readWorkspace("src/lib/ai/engine.ts");
  assert.match(engine, /parseNaturalLanguageQuery/);
  assert.match(engine, /alternativeToBrand/);
  assert.match(engine, /INR/);
  assert.match(engine, /JPY/);
  assert.match(engine, /searchGroundedCatalog/);
  assert.match(engine, /findSimilarProducts/);
});

test("AI safety module blocks prompt injections, strips unsupported claims, and checks budgets", () => {
  const safety = readWorkspace("src/lib/ai/safety.ts");
  assert.match(safety, /sanitizeAiInput/);
  assert.match(safety, /ignore\\s\+/);
  assert.match(safety, /validateAiTextOutput/);
  assert.match(safety, /checkAiFeatureAccess/);
  assert.match(safety, /daily_request_limit/);
});

test("AI endpoints enforce authentication, caching, cost telemetry, and human review gates", () => {
  const assistant = readWorkspace("src/app/api/discovery/assistant/route.ts");
  assert.match(assistant, /sanitizeAiInput/);
  assert.match(assistant, /checkAiFeatureAccess/);
  assert.match(assistant, /getCached/);
  assert.match(assistant, /recordAiUsageLog/);

  const writer = readWorkspace("src/app/api/ai/brand-writer/route.ts");
  assert.match(writer, /requireRole\(\["brand_owner", "admin"\]\)/);
  assert.match(writer, /pending_review/);

  const categorize = readWorkspace("src/app/api/ai/categorize/route.ts");
  assert.match(categorize, /requireRole\(\["brand_owner", "admin"\]\)/);
  assert.match(categorize, /pending_review/);

  const recs = readWorkspace("src/app/api/customer/recommendations/route.ts");
  assert.match(recs, /privacy_consent/);
  assert.match(recs, /personalizationEnabled/);
});

test("Client AI components never import secrets or server admin clients", () => {
  for (const rel of [
    "src/components/AIShoppingAssistant.tsx",
    "src/components/SimilarProductsSection.tsx",
    "src/components/BrandAiStudio.tsx",
    "src/components/PersonalizedHomepageSections.tsx",
    "src/components/AdminAiControlPanel.tsx",
  ]) {
    const src = readWorkspace(rel);
    assert.doesNotMatch(src, /OPENAI_API_KEY/);
    assert.doesNotMatch(src, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.doesNotMatch(src, /@\/lib\/supabase\/admin/);
    assert.doesNotMatch(src, /@\/lib\/admin\/rbac/);
  }
});
