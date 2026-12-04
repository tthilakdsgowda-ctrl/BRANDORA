import { NextResponse } from "next/server";
import {
  checkAdminRateLimit,
  requireAdminPermission,
  writeAdminAuditLog,
  type AdminPermission,
} from "@/lib/admin/rbac";

type ReportType =
  | "customers"
  | "brands"
  | "verifications"
  | "products"
  | "advertisements"
  | "payments"
  | "subscriptions"
  | "revenue"
  | "affiliate";

const REPORT_PERMISSION: Record<ReportType, AdminPermission> = {
  customers: "customers.read",
  brands: "reports.operational",
  verifications: "reports.operational",
  products: "reports.operational",
  advertisements: "reports.operational",
  payments: "reports.financial",
  subscriptions: "reports.financial",
  revenue: "reports.financial",
  affiliate: "reports.financial",
};

function safeCsvCell(val: unknown): string {
  let str = val === null || val === undefined ? "" : String(val);
  // Prevent CSV formula injection in spreadsheet tools
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  return [
    headers.map(safeCsvCell).join(","),
    ...rows.map((r) => r.map(safeCsvCell).join(",")),
  ].join("\n");
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  return `${local.slice(0, 2)}***@${domain}`;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const reportType = (searchParams.get("type") ?? "") as ReportType;
  const fromDate = searchParams.get("from");
  const toDate = searchParams.get("to");

  const perm = REPORT_PERMISSION[reportType];
  if (!perm) {
    return NextResponse.json(
      {
        error:
          "Invalid report type. Supported: customers, brands, verifications, products, advertisements, payments, subscriptions, revenue, affiliate.",
      },
      { status: 400 }
    );
  }

  const { errorResponse, session, supabase } = await requireAdminPermission(perm);
  if (errorResponse || !session || !supabase) return errorResponse!;

  const limitCheck = checkAdminRateLimit(session.userId, "csv_export", 30);
  if (!limitCheck.allowed) {
    return NextResponse.json(
      { error: "Export rate limit exceeded. Wait before downloading another CSV." },
      { status: 429 }
    );
  }

  const applyDateFilter = <T extends { gte: (col: string, val: string) => T; lte: (col: string, val: string) => T }>(
    q: T,
    col = "created_at"
  ): T => {
    let next = q;
    if (fromDate) next = next.gte(col, `${fromDate}T00:00:00.000Z`);
    if (toDate) next = next.lte(col, `${toDate}T23:59:59.999Z`);
    return next;
  };

  let csv = "";

  if (reportType === "customers") {
    let q = supabase
      .from("profiles")
      .select("id, full_name, email, region, preferred_currency, account_status, created_at")
      .eq("role", "customer")
      .order("created_at", { ascending: false })
      .limit(5000);
    q = applyDateFilter(q);
    const { data } = await q;
    csv = toCsv(
      ["ID", "Full Name", "Masked Email", "Region", "Currency", "Account Status", "Created At"],
      (data ?? []).map((r) => [
        r.id,
        r.full_name,
        maskEmail(r.email),
        r.region,
        r.preferred_currency,
        r.account_status,
        r.created_at,
      ])
    );
  } else if (reportType === "brands") {
    let q = supabase
      .from("brands")
      .select("id, name, slug, country, official_url, approval_status, is_verified, is_trending, created_at")
      .order("created_at", { ascending: false })
      .limit(5000);
    q = applyDateFilter(q);
    const { data } = await q;
    csv = toCsv(
      ["ID", "Name", "Slug", "Country", "Official URL", "Approval Status", "Verified", "Trending", "Created At"],
      (data ?? []).map((r) => [
        r.id,
        r.name,
        r.slug,
        r.country,
        r.official_url,
        r.approval_status,
        r.is_verified,
        r.is_trending,
        r.created_at,
      ])
    );
  } else if (reportType === "verifications") {
    let q = supabase
      .from("brand_verification_requests")
      .select("id, brand_id, verification_method, official_domain, status, rejection_reason, reviewed_at, created_at")
      .order("created_at", { ascending: false })
      .limit(5000);
    q = applyDateFilter(q);
    const { data } = await q;
    csv = toCsv(
      ["ID", "Brand ID", "Method", "Domain", "Status", "Rejection Reason", "Reviewed At", "Created At"],
      (data ?? []).map((r) => [
        r.id,
        r.brand_id,
        r.verification_method,
        r.official_domain,
        r.status,
        r.rejection_reason ?? "",
        r.reviewed_at ?? "",
        r.created_at,
      ])
    );
  } else if (reportType === "products") {
    let q = supabase
      .from("products")
      .select("id, brand_id, title, price_cents, currency, availability, listing_status, is_trending, created_at")
      .order("created_at", { ascending: false })
      .limit(5000);
    q = applyDateFilter(q);
    const { data } = await q;
    csv = toCsv(
      ["ID", "Brand ID", "Title", "Price", "Currency", "Availability", "Listing Status", "Trending", "Created At"],
      (data ?? []).map((r) => [
        r.id,
        r.brand_id,
        r.title,
        ((r.price_cents ?? 0) / 100).toFixed(2),
        r.currency,
        r.availability,
        r.listing_status,
        r.is_trending,
        r.created_at,
      ])
    );
  } else if (reportType === "advertisements") {
    let q = supabase
      .from("campaigns")
      .select("id, brand_id, name, format_key, budget_cents, currency, campaign_status, approval_status, payment_status, start_date, end_date, created_at")
      .order("created_at", { ascending: false })
      .limit(5000);
    q = applyDateFilter(q);
    const { data } = await q;
    csv = toCsv(
      ["Campaign ID", "Brand ID", "Name", "Format", "Budget", "Currency", "Status", "Moderation", "Payment", "Start", "End", "Created At"],
      (data ?? []).map((r) => [
        r.id,
        r.brand_id,
        r.name,
        r.format_key,
        ((r.budget_cents ?? 0) / 100).toFixed(2),
        r.currency,
        r.campaign_status,
        r.approval_status,
        r.payment_status,
        r.start_date,
        r.end_date,
        r.created_at,
      ])
    );
  } else if (reportType === "payments" || reportType === "revenue") {
    let q = supabase
      .from("payments")
      .select("id, invoice_number, user_id, brand_id, payment_type, provider, amount_cents, subtotal_cents, tax_cents, currency, status, paid_at, created_at")
      .order("created_at", { ascending: false })
      .limit(5000);
    if (reportType === "revenue") q = q.eq("status", "succeeded");
    q = applyDateFilter(q);
    const { data } = await q;
    csv = toCsv(
      ["Transaction ID", "Invoice", "User ID", "Brand ID", "Purpose", "Provider", "Subtotal", "Tax", "Total", "Currency", "Status", "Paid At", "Created At"],
      (data ?? []).map((r) => [
        r.id,
        r.invoice_number ?? "",
        r.user_id,
        r.brand_id ?? "",
        r.payment_type,
        r.provider ?? "stripe",
        (((r.subtotal_cents ?? r.amount_cents) ?? 0) / 100).toFixed(2),
        ((r.tax_cents ?? 0) / 100).toFixed(2),
        ((r.amount_cents ?? 0) / 100).toFixed(2),
        r.currency,
        r.status,
        r.paid_at ?? "",
        r.created_at,
      ])
    );
  } else if (reportType === "subscriptions") {
    let q = supabase
      .from("subscriptions")
      .select("id, brand_id, owner_id, plan, billing_cycle, status, product_limit, provider, current_period_end, created_at")
      .order("created_at", { ascending: false })
      .limit(5000);
    q = applyDateFilter(q);
    const { data } = await q;
    csv = toCsv(
      ["Subscription ID", "Brand ID", "Owner ID", "Plan", "Cycle", "Status", "Product Limit", "Provider", "Period End", "Created At"],
      (data ?? []).map((r) => [
        r.id,
        r.brand_id,
        r.owner_id,
        r.plan,
        r.billing_cycle,
        r.status,
        r.product_limit,
        r.provider ?? "free",
        r.current_period_end ?? "",
        r.created_at,
      ])
    );
  } else if (reportType === "affiliate") {
    let q = supabase
      .from("clicks")
      .select("id, target_type, brand_id, product_id, advertisement_id, referrer, created_at")
      .in("target_type", ["product", "brand_website"])
      .order("created_at", { ascending: false })
      .limit(5000);
    q = applyDateFilter(q);
    const { data } = await q;
    csv = toCsv(
      ["Click ID", "Target Type", "Brand ID", "Product ID", "Referrer", "Timestamp"],
      (data ?? []).map((r) => [
        r.id,
        r.target_type,
        r.brand_id ?? "",
        r.product_id ?? "",
        r.referrer ?? "",
        r.created_at,
      ])
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: `report.exported_${reportType}`,
    entityType: "report",
    metadata: { reportType, fromDate, toDate },
  });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="brandora-${reportType}-report.csv"`,
    },
  });
}
