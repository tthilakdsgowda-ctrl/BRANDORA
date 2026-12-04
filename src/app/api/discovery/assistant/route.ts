import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSessionContext } from "@/lib/auth/session";
import { getCached, setCached } from "@/lib/discovery/cache";
import {
  checkAiFeatureAccess,
  recordAiUsageLog,
  sanitizeAiInput,
} from "@/lib/ai/safety";
import {
  parseNaturalLanguageQuery,
  searchGroundedCatalog,
  type ExtractedNlIntent,
} from "@/lib/ai/engine";

export async function POST(request: Request) {
  const started = Date.now();
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const fp = createHash("sha256").update(ip).digest("hex").slice(0, 16);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawQuery = String(body.query ?? "");
  const inputCheck = sanitizeAiInput(rawQuery, 300);

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  const { session } = await getSessionContext();

  if (!inputCheck.safe) {
    await recordAiUsageLog(admin, {
      featureKey: "shopping_assistant",
      actorRole: session?.role ?? "anonymous",
      status: "blocked_safety",
      errorCode: inputCheck.reason ?? "unsafe_input",
      latencyMs: Date.now() - started,
    });
    return NextResponse.json(
      { error: inputCheck.reason ?? "Invalid assistant query." },
      { status: 400 }
    );
  }

  const gate = await checkAiFeatureAccess(admin, "shopping_assistant", fp, 30);
  if (!gate.allowed) {
    await recordAiUsageLog(admin, {
      featureKey: "shopping_assistant",
      actorRole: session?.role ?? "anonymous",
      status: gate.reason?.includes("disabled") ? "disabled" : "rate_limited",
      errorCode: gate.reason ?? "blocked",
      latencyMs: Date.now() - started,
    });
    return NextResponse.json(
      { error: gate.reason ?? "AI assistant unavailable." },
      { status: gate.reason?.includes("disabled") ? 503 : 429 }
    );
  }

  const overrides =
    body.filters && typeof body.filters === "object"
      ? (body.filters as Partial<ExtractedNlIntent>)
      : undefined;

  const intent = parseNaturalLanguageQuery(inputCheck.cleaned, overrides);
  const cacheKey = `ai:assistant:${JSON.stringify(intent)}`;

  const cachedPayload = getCached<Record<string, unknown>>(cacheKey);
  if (cachedPayload) {
    await recordAiUsageLog(admin, {
      featureKey: "shopping_assistant",
      actorRole: session?.role ?? "anonymous",
      cached: true,
      latencyMs: Date.now() - started,
      status: "success",
    });
    return NextResponse.json({ ...cachedPayload, cached: true });
  }

  const { products, alternativeBrands, source } = await searchGroundedCatalog(
    supabase,
    intent,
    6
  );

  const filterSummaryParts: string[] = [];
  if (intent.category) filterSummaryParts.push(`category "${intent.category}"`);
  if (intent.country) filterSummaryParts.push(`origin "${intent.country}"`);
  if (intent.maxPrice !== null) {
    filterSummaryParts.push(`under ${intent.currency} ${intent.maxPrice}`);
  }
  if (intent.alternativeToBrand) {
    filterSummaryParts.push(`alternatives to "${intent.alternativeToBrand}"`);
  }

  const reply =
    products.length > 0 || alternativeBrands.length > 0
      ? `Found ${products.length} verified product(s) and ${alternativeBrands.length} brand(s)${
          filterSummaryParts.length > 0 ? ` for ${filterSummaryParts.join(", ")}` : ""
        } using ${source === "database" ? "live BRANDORA records" : "current catalog records"}.`
      : `No verified products matched${
          filterSummaryParts.length > 0 ? ` ${filterSummaryParts.join(", ")}` : " that query"
        }. Adjust a filter chip below or broaden your budget.`;

  const payload = {
    found: products.length > 0 || alternativeBrands.length > 0,
    source,
    extracted: intent,
    reply,
    recommendations: products,
    alternativeBrands,
  };

  setCached(cacheKey, payload, gate.cacheTtlSeconds * 1000);

  await recordAiUsageLog(admin, {
    featureKey: "shopping_assistant",
    actorRole: session?.role ?? "anonymous",
    cached: false,
    latencyMs: Date.now() - started,
    status: "success",
  });

  return NextResponse.json(payload);
}
