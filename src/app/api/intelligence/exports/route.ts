import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  buildSimplePdfReport,
  computeCtr,
  METRIC_DEFINITIONS,
  resolveBrandAnalyticsCapabilities,
  resolveDateWindow,
} from "@/lib/intelligence/engine";

function safeCsvCell(val: unknown): string {
  let s = val === null || val === undefined ? "" : String(val);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

async function loadBrandReportPayload(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  brandId: string,
  range: string,
  from: string | null,
  to: string | null,
  maxDays?: number
) {
  const { sinceIso, untilIso, label: periodLabel } = resolveDateWindow({
    range,
    from,
    to,
    maxHistoricalDays: maxDays,
  });

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, name, slug, country")
    .eq("id", brandId)
    .single();
  if (!brand) return null;

  let evQ = supabase
    .from("discovery_events")
    .select("event_type, product_id, session_fingerprint, metadata, created_at")
    .eq("brand_id", brandId);
  if (sinceIso) evQ = evQ.gte("created_at", sinceIso);
  if (untilIso) evQ = evQ.lte("created_at", untilIso);

  let rollQ = supabase.from("daily_brand_metrics").select("*").eq("brand_id", brandId);
  if (sinceIso) rollQ = rollQ.gte("metric_date", sinceIso.slice(0, 10));
  if (untilIso) rollQ = rollQ.lte("metric_date", untilIso.slice(0, 10));

  const [evRes, rollRes, favRes, prodRes] = await Promise.all([
    evQ,
    rollQ,
    supabase.from("favourites").select("id", { count: "exact", head: true }).eq("brand_id", brandId),
    supabase.from("products").select("id, title").eq("brand_id", brandId),
  ]);

  const events = evRes.data ?? [];
  const rollups = rollRes.data ?? [];

  const profileViews = Math.max(
    rollups.reduce((a, r) => a + (r.profile_views ?? 0), 0),
    events.filter((e) => e.event_type === "brand_view").length
  );
  const productViews = Math.max(
    rollups.reduce((a, r) => a + (r.product_views ?? 0), 0),
    events.filter((e) => e.event_type === "product_view").length
  );
  const outboundClicks = Math.max(
    rollups.reduce((a, r) => a + (r.outbound_clicks ?? 0), 0),
    events.filter((e) => e.event_type === "official_website_click").length
  );
  const uniqueSessions = new Set(events.map((e) => e.session_fingerprint)).size;
  const ctrPercent = computeCtr(outboundClicks, profileViews + productViews);

  return {
    brand,
    periodLabel,
    profileViews,
    productViews,
    outboundClicks,
    uniqueSessions,
    ctrPercent,
    brandFollows: favRes.count ?? 0,
    productCount: (prodRes.data ?? []).length,
  };
}

/**
 * POST /api/intelligence/exports
 * Creates an authorized report_exports record with a time-limited token (24h expiry).
 */
export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const brandId = String(body.brandId ?? "").trim();
  const format = body.format === "pdf" ? "pdf" : "csv";
  const range = String(body.range ?? "30d");
  const from = typeof body.from === "string" ? body.from : null;
  const to = typeof body.to === "string" ? body.to : null;

  if (!brandId) {
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, name")
    .eq("id", brandId)
    .single();

  if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const caps = await resolveBrandAnalyticsCapabilities(supabase, brandId, session.role);
  if (!caps.exportEnabled && session.role !== "admin") {
    return NextResponse.json(
      { error: "Report exports require an active Growth, Pro, or Business analytics plan." },
      { status: 403 }
    );
  }

  const token = randomBytes(20).toString("hex");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const downloadUrl = `/api/intelligence/exports?id=${encodeURIComponent(brandId)}&token=${encodeURIComponent(token)}&format=${format}&range=${encodeURIComponent(range)}${from ? `&from=${encodeURIComponent(from)}` : ""}${to ? `&to=${encodeURIComponent(to)}` : ""}`;

  const { data: exportRow, error } = await supabase
    .from("report_exports")
    .insert({
      user_id: session.userId,
      brand_id: brandId,
      report_type: "brand_intelligence",
      format,
      date_range_label: from && to ? `${from} to ${to}` : range,
      file_path: downloadUrl,
      download_token: token,
      expires_at: expiresAt,
    })
    .select()
    .single();

  if (error || !exportRow) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create report export record." },
      { status: 400 }
    );
  }

  return NextResponse.json({ export: exportRow, downloadUrl }, { status: 201 });
}

/**
 * GET /api/intelligence/exports
 * Streams authorized CSV or PDF report (or lists user's export history when ?list=true).
 */
export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get("brandId") ?? searchParams.get("id") ?? "";

  if (searchParams.get("list") === "true") {
    let q = supabase
      .from("report_exports")
      .select("id, brand_id, report_type, format, date_range_label, file_path, expires_at, created_at")
      .order("created_at", { ascending: false })
      .limit(25);
    if (session.role !== "admin") q = q.eq("user_id", session.userId);
    if (brandId) q = q.eq("brand_id", brandId);
    const { data } = await q;
    return NextResponse.json({ exports: data ?? [] });
  }

  if (!brandId) {
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  const { data: brandCheck } = await supabase
    .from("brands")
    .select("id, owner_id")
    .eq("id", brandId)
    .single();

  if (!brandCheck || (brandCheck.owner_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const caps = await resolveBrandAnalyticsCapabilities(supabase, brandId, session.role);
  if (!caps.exportEnabled && session.role !== "admin") {
    return NextResponse.json(
      { error: "Report exports require an active Growth, Pro, or Business analytics plan." },
      { status: 403 }
    );
  }

  const token = searchParams.get("token");
  if (token) {
    const { data: exp } = await supabase
      .from("report_exports")
      .select("expires_at, user_id")
      .eq("download_token", token)
      .maybeSingle();

    if (!exp || (exp.user_id !== session.userId && session.role !== "admin")) {
      return NextResponse.json({ error: "Invalid export download token." }, { status: 403 });
    }
    if (new Date(exp.expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: "Download link has expired." }, { status: 410 });
    }
  }

  const format = searchParams.get("format") === "pdf" ? "pdf" : "csv";
  const range = searchParams.get("range") ?? "30d";
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const report = await loadBrandReportPayload(
    supabase,
    brandId,
    range,
    from,
    to,
    session.role === "admin" ? undefined : caps.historicalDaysLimit
  );
  if (!report) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const generatedAt = new Date().toISOString();

  if (format === "pdf") {
    const pdfBuf = buildSimplePdfReport({
      title: "BRANDORA Brand Intelligence Report",
      brandName: report.brand.name,
      periodLabel: report.periodLabel,
      generatedAt,
      lines: [
        `Brand Country: ${report.brand.country} | Listed Products: ${report.productCount}`,
        "",
        "SUMMARY METRICS (Deduplicated, Bot-Filtered):",
        `  Profile Views: ${report.profileViews}`,
        `  Product Views: ${report.productViews}`,
        `  Unique Sessions: ${report.uniqueSessions}`,
        `  Outbound Website Clicks: ${report.outboundClicks}`,
        `  Click-Through Rate (CTR): ${report.ctrPercent}%`,
        `  Brand Follows: ${report.brandFollows}`,
        "",
        "METRIC DEFINITIONS:",
        ...METRIC_DEFINITIONS.map((m) => `  - ${m.label}: ${m.formula}`),
        "",
        "Notice: Data reflects activity within BRANDORA. External clicks do not imply purchases.",
      ],
    });

    return new NextResponse(new Uint8Array(pdfBuf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="brandora-${report.brand.slug}-intelligence.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const csvLines = [
    ["Brand", report.brand.name].map(safeCsvCell).join(","),
    ["Report Period", report.periodLabel].map(safeCsvCell).join(","),
    ["Generated At", generatedAt].map(safeCsvCell).join(","),
    ["Metric", "Value", "Definition"].map(safeCsvCell).join(","),
    ["Profile Views", report.profileViews, "Deduplicated brand profile views"].map(safeCsvCell).join(","),
    ["Product Views", report.productViews, "Deduplicated product detail views"].map(safeCsvCell).join(","),
    ["Unique Sessions", report.uniqueSessions, "Unique daily anonymized sessions"].map(safeCsvCell).join(","),
    ["Outbound Website Clicks", report.outboundClicks, "Confirmed outbound link clicks"].map(safeCsvCell).join(","),
    ["CTR (%)", report.ctrPercent, METRIC_DEFINITIONS[0].formula].map(safeCsvCell).join(","),
    ["Brand Follows", report.brandFollows, "Active customer favourites/follows"].map(safeCsvCell).join(","),
  ];

  return new NextResponse(csvLines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="brandora-${report.brand.slug}-intelligence.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
