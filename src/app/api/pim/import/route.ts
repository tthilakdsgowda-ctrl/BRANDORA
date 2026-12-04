import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { parsePagination, slugify } from "@/lib/validation/schemas";
import { checkPublicRateLimit } from "@/lib/security/trust";
import { getBrandSubscription, recordAuditLog } from "@/lib/brand/serverHelpers";
import {
  autoSuggestColumnMapping,
  parseCsvText,
  parseXlsxBuffer,
  PIM_TARGET_FIELDS,
  type PimTargetField,
} from "@/lib/pim/spreadsheet";
import {
  computeProductQualityScore,
  detectProductDuplicates,
  validatePimMappedRow,
} from "@/lib/pim/core";

const MAX_CATALOG_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_ROWS_PER_UPLOAD = 2000;

export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);
  const brandId = searchParams.get("brandId")?.trim();

  let query = supabase
    .from("pim_import_jobs")
    .select("*", { count: "exact" })
    .eq("submitted_by", session.userId)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (brandId) query = query.eq("brand_id", brandId);

  const { data, count, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({
    jobs: data ?? [],
    pagination: { page, limit, total: count ?? 0 },
  });
}

function applyColumnMapping(
  rawRow: Record<string, string>,
  mapping: Partial<Record<PimTargetField, string>>
): Record<string, string> {
  const mapped: Record<string, string> = {};
  for (const field of PIM_TARGET_FIELDS) {
    const colHeader = mapping[field];
    if (colHeader && rawRow[colHeader] !== undefined) {
      mapped[field] = rawRow[colHeader];
    } else if (rawRow[field] !== undefined) {
      mapped[field] = rawRow[field];
    }
  }
  return mapped;
}

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  if (!checkPublicRateLimit(`pim-import:${session.userId}`, 15, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Import rate limit exceeded." }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const formData = await request.formData();
  const mode = String(formData.get("mode") ?? "preview");
  const brandId = String(formData.get("brandId") ?? "").trim();
  const mappingJson = formData.get("mapping");
  const file = formData.get("file");

  if (!brandId) {
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, name, country")
    .eq("id", brandId)
    .single();

  if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden: brand not owned by you." }, { status: 403 });
  }

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "CSV or .xlsx spreadsheet file is required." }, { status: 400 });
  }
  if (file.size > MAX_CATALOG_BYTES || file.size === 0) {
    return NextResponse.json(
      { error: "File must be non-empty and under 5MB." },
      { status: 400 }
    );
  }

  const lowerName = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());
  let sourceType: "csv" | "excel";
  let parsed: { headers: string[]; rows: Record<string, string>[] };

  if (lowerName.endsWith(".xlsx")) {
    // Check ZIP magic bytes PK\x03\x04
    if (buffer.length < 4 || buffer.readUInt32LE(0) !== 0x04034b50) {
      return NextResponse.json({ error: "Invalid .xlsx ZIP signature." }, { status: 400 });
    }
    sourceType = "excel";
    try {
      parsed = parseXlsxBuffer(buffer, MAX_ROWS_PER_UPLOAD);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Unable to parse .xlsx file." },
        { status: 400 }
      );
    }
  } else if (lowerName.endsWith(".csv")) {
    sourceType = "csv";
    parsed = parseCsvText(buffer.toString("utf8"), MAX_ROWS_PER_UPLOAD);
  } else {
    return NextResponse.json(
      { error: "Unsupported file format. Upload .csv or .xlsx." },
      { status: 400 }
    );
  }

  if (parsed.rows.length === 0) {
    return NextResponse.json({ error: "Uploaded spreadsheet has no data rows." }, { status: 400 });
  }

  let userMapping: Partial<Record<PimTargetField, string>> = autoSuggestColumnMapping(
    parsed.headers
  );
  if (typeof mappingJson === "string" && mappingJson.trim()) {
    try {
      userMapping = { ...userMapping, ...JSON.parse(mappingJson) };
    } catch {
      return NextResponse.json({ error: "Invalid column mapping JSON." }, { status: 400 });
    }
  }

  // Fetch existing products for brand to detect duplicates
  const { data: existingProducts } = await supabase
    .from("products")
    .select("id, sku, model_number, title, official_store_url, image_hash")
    .eq("brand_id", brandId)
    .limit(2000);

  const existingPool = existingProducts ?? [];

  if (mode === "preview") {
    const previewErrors: string[] = [];
    let duplicateCandidates = 0;
    const sampleRows = parsed.rows.slice(0, 10).map((raw, idx) => {
      const mapped = applyColumnMapping(raw, userMapping);
      const val = validatePimMappedRow(mapped, idx + 1);
      if (!val.valid) previewErrors.push(...val.errors);
      const dup = val.normalized ? detectProductDuplicates(val.normalized, existingPool) : null;
      if (dup) duplicateCandidates += 1;
      return {
        rowNumber: idx + 1,
        mapped,
        valid: val.valid,
        errors: val.errors,
        duplicateMatch: dup,
      };
    });

    return NextResponse.json({
      sourceType,
      fileName: file.name,
      headers: parsed.headers,
      suggestedMapping: userMapping,
      totalRows: parsed.rows.length,
      previewDuplicateCount: duplicateCandidates,
      previewErrors,
      sampleRows,
    });
  }

  // Execute Bulk Import in Chunked Batches with Checkpoint Recovery
  const subscription = await getBrandSubscription(supabase, brandId);
  const { count: currentCount } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", brandId);

  const remainingCapacity = Math.max(0, subscription.productLimit - (currentCount ?? 0));

  const { data: jobRow, error: jobErr } = await supabase
    .from("pim_import_jobs")
    .insert({
      brand_id: brandId,
      submitted_by: session.userId,
      source_type: sourceType,
      file_name: file.name,
      column_mapping: userMapping,
      total_rows: parsed.rows.length,
      status: "processing",
    })
    .select("id")
    .single();

  if (jobErr || !jobRow) {
    return NextResponse.json({ error: jobErr?.message ?? "Failed to queue import job." }, { status: 400 });
  }

  const { data: catRows } = await supabase.from("categories").select("id, name, slug");
  const defaultCatId = catRows?.[0]?.id;
  if (!defaultCatId) {
    return NextResponse.json({ error: "Categories table has no seeded category." }, { status: 500 });
  }

  const rowErrors: string[] = [];
  let createdCount = 0;
  let duplicateFlaggedCount = 0;
  let processedRows = 0;

  // Process in batches of 50 with checkpoint updates
  const BATCH_SIZE = 50;
  for (let start = 0; start < parsed.rows.length; start += BATCH_SIZE) {
    const slice = parsed.rows.slice(start, start + BATCH_SIZE);
    for (let j = 0; j < slice.length; j += 1) {
      const rowNum = start + j + 1;
      processedRows += 1;

      if (createdCount >= remainingCapacity) {
        rowErrors.push(
          `Row ${rowNum}: Subscription plan product limit (${subscription.productLimit}) reached.`
        );
        continue;
      }

      const mapped = applyColumnMapping(slice[j], userMapping);
      const val = validatePimMappedRow(mapped, rowNum);
      if (!val.valid || !val.normalized) {
        rowErrors.push(...val.errors);
        continue;
      }

      const norm = val.normalized;
      const catMatch = (catRows ?? []).find(
        (c) =>
          c.name.toLowerCase() === norm.category.toLowerCase() ||
          c.slug.toLowerCase() === slugify(norm.category)
      );
      const catId = catMatch?.id ?? defaultCatId;

      const quality = computeProductQualityScore({
        title: norm.title,
        sku: norm.sku,
        model_number: norm.model_number,
        description: norm.description,
        category_id: catId,
        image_url: norm.image_url,
        price_cents: norm.price_cents,
        currency: norm.currency,
        official_store_url: norm.official_store_url,
        country_code: norm.country_code ?? brand.country,
        variation_count: norm.variation ? 1 : 0,
      });

      const dupMatch = detectProductDuplicates(norm, existingPool);
      const slug = `${slugify(norm.title)}-${Date.now().toString(36).slice(-4)}-${rowNum}`;

      const { data: insertedProd, error: prodErr } = await supabase
        .from("products")
        .insert({
          brand_id: brandId,
          category_id: catId,
          slug,
          title: norm.title,
          sku: norm.sku,
          model_number: norm.model_number,
          subcategory: norm.subcategory,
          description: norm.description,
          image_url: norm.image_url,
          image_hash: norm.image_hash,
          price_cents: norm.price_cents,
          currency: norm.currency,
          availability: norm.availability,
          official_store_url: norm.official_store_url,
          country_code: norm.country_code ?? brand.country,
          quality_score: quality.score,
          listing_status: "pending",
        })
        .select("id, sku, model_number, title, official_store_url, image_hash")
        .single();

      if (prodErr || !insertedProd) {
        rowErrors.push(`Row ${rowNum}: ${prodErr?.message ?? "Insert rejected."}`);
        continue;
      }

      createdCount += 1;
      existingPool.push(insertedProd);

      if (norm.variation) {
        await supabase.from("product_variations").insert({
          product_id: insertedProd.id,
          sku: norm.sku || `${insertedProd.id.slice(0, 8)}-V1`,
          size: norm.variation.size,
          color: norm.variation.color,
          model_variant: norm.variation.model_variant,
          price_cents: norm.price_cents,
          currency: norm.currency,
          availability: norm.availability,
        });
      }

      await supabase.from("product_history").insert({
        product_id: insertedProd.id,
        brand_id: brandId,
        changed_by: session.userId,
        change_source: "bulk_import",
        new_price_cents: norm.price_cents,
        new_availability: norm.availability,
        new_description: norm.description,
        new_image_url: norm.image_url,
      });

      if (dupMatch) {
        duplicateFlaggedCount += 1;
        await supabase.from("pim_duplicate_candidates").insert({
          brand_id: brandId,
          product_a_id: dupMatch.existingProductId,
          product_b_id: insertedProd.id,
          candidate_title: norm.title,
          candidate_sku: norm.sku,
          match_reason: dupMatch.matchReason,
          confidence_score: dupMatch.confidenceScore,
          status: "pending_review",
        });
      }
    }

    await supabase
      .from("pim_import_jobs")
      .update({ last_checkpoint_row: processedRows, processed_rows: processedRows })
      .eq("id", jobRow.id);
  }

  const finalStatus =
    createdCount === 0 && rowErrors.length > 0
      ? "failed"
      : rowErrors.length > 0
        ? "completed_with_errors"
        : "completed";

  const { data: finalJob } = await supabase
    .from("pim_import_jobs")
    .update({
      processed_rows: processedRows,
      created_count: createdCount,
      duplicate_flagged_count: duplicateFlaggedCount,
      error_count: rowErrors.length,
      errors: rowErrors.slice(0, 200),
      status: finalStatus,
      completed_at: new Date().toISOString(),
    })
    .eq("id", jobRow.id)
    .select("*")
    .single();

  await recordAuditLog(supabase, {
    brandId,
    action: "pim.bulk_import",
    entityType: "pim_import_job",
    entityId: jobRow.id,
    newValue: { createdCount, duplicateFlaggedCount, errorCount: rowErrors.length },
  });

  return NextResponse.json({ job: finalJob }, { status: 201 });
}
