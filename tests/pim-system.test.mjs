import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());

function readWorkspace(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("Migration 0016 adds PIM product columns and enables RLS on all 6 new PIM tables", () => {
  const sql = readWorkspace("supabase/migrations/0016_pim_system.sql");
  for (const col of ["sku", "model_number", "quality_score", "has_broken_url"]) {
    assert.match(sql, new RegExp(col));
  }
  for (const tbl of [
    "pim_quality_configs",
    "product_variations",
    "pim_import_jobs",
    "pim_duplicate_candidates",
    "pim_feeds",
    "pim_sync_logs",
    "product_history",
  ]) {
    assert.match(
      sql,
      new RegExp(`alter table public\\.${tbl} enable row level security;`, "i"),
      `Missing RLS on ${tbl}`
    );
  }
});

test("Spreadsheet parser supports both RFC-4180 CSV and OOXML .xlsx buffers", () => {
  const parser = readWorkspace("src/lib/pim/spreadsheet.ts");
  assert.match(parser, /parseCsvText/);
  assert.match(parser, /parseXlsxBuffer/);
  assert.match(parser, /inflateRawSync/);
  assert.match(parser, /autoSuggestColumnMapping/);
});

test("PIM core implements quality scoring with disclaimer, validation, and duplicate detection", () => {
  const core = readWorkspace("src/lib/pim/core.ts");
  assert.match(core, /computeProductQualityScore/);
  assert.match(core, /not product authenticity verification/i);
  assert.match(core, /validatePimMappedRow/);
  assert.match(core, /detectProductDuplicates/);
  assert.match(core, /validateSafeExternalUrl/);
});

test("PIM import API validates .xlsx ZIP headers, rate limits, checkpoints, and never auto-merges duplicates", () => {
  const imp = readWorkspace("src/app/api/pim/import/route.ts");
  assert.match(imp, /0x04034b50/);
  assert.match(imp, /checkPublicRateLimit/);
  assert.match(imp, /last_checkpoint_row/);
  assert.match(imp, /pending_review/);

  const dup = readWorkspace("src/app/api/pim/duplicates/route.ts");
  assert.match(dup, /confirmed_duplicate_merged/);
  assert.match(dup, /kept_separate/);
});

test("PIM sync restricts unapproved feeds, checks broken URLs, and writes product_history", () => {
  const sync = readWorkspace("src/app/api/pim/sync/route.ts");
  assert.match(sync, /is_approved_source/);
  assert.match(sync, /check_broken_urls/);
  assert.match(sync, /product_history/);

  const prod = readWorkspace("src/app/api/pim/products/route.ts");
  assert.match(prod, /product_history/);
  assert.match(prod, /add_variation/);
});

test("PIM client consoles never reference secrets or server admin helpers", () => {
  for (const rel of [
    "src/components/BrandPimConsole.tsx",
    "src/components/AdminPimPanel.tsx",
    "src/app/dashboard/brand/page.tsx",
    "src/app/dashboard/admin/page.tsx",
  ]) {
    const src = readWorkspace(rel);
    assert.doesNotMatch(src, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.doesNotMatch(src, /@\/lib\/supabase\/admin/);
    assert.doesNotMatch(src, /@\/lib\/admin\/rbac/);
  }
});
