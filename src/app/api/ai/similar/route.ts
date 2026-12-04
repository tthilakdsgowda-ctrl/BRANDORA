import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCached, setCached } from "@/lib/discovery/cache";
import { checkAiFeatureAccess, recordAiUsageLog } from "@/lib/ai/safety";
import { findSimilarProducts } from "@/lib/ai/engine";

export async function GET(request: Request) {
  const started = Date.now();
  const { searchParams } = new URL(request.url);
  const productRef = (searchParams.get("product") ?? "").trim();
  const limit = Math.min(8, Math.max(1, Number(searchParams.get("limit") ?? 4) || 4));

  if (!productRef) {
    return NextResponse.json(
      { error: "product query parameter (id or slug) is required." },
      { status: 400 }
    );
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const fp = createHash("sha256").update(ip).digest("hex").slice(0, 16);

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  const gate = await checkAiFeatureAccess(admin, "similarity_search", fp, 45);
  if (!gate.allowed) {
    return NextResponse.json({ error: gate.reason }, { status: 429 });
  }

  const cacheKey = `ai:similar:${productRef}:${limit}`;
  const cached = getCached<{ targetTitle: string | null; similar: unknown[] }>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true });
  }

  const result = await findSimilarProducts(supabase, productRef, limit);
  setCached(cacheKey, result, gate.cacheTtlSeconds * 1000);

  await recordAiUsageLog(admin, {
    featureKey: "similarity_search",
    actorRole: "visitor",
    latencyMs: Date.now() - started,
    cached: false,
    status: "success",
  });

  return NextResponse.json({ ...result, cached: false });
}
