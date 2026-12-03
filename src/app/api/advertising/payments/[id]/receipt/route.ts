import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { formatAdCurrency, FORMAT_LABELS, type AdFormatKey } from "@/lib/advertising/config";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse, session } = await requireRole([
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") ?? "html";

  const { data: payment, error } = await supabase
    .from("payments")
    .select(
      "*, brands(name, country, business_email, official_url), campaigns(name, format_key, start_date, end_date), profiles(full_name, email)"
    )
    .eq("id", id)
    .single();

  if (error || !payment) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }
  if (payment.user_id !== session.userId && session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  if (format === "json") {
    return NextResponse.json({ receipt: payment });
  }

  const brandRel = payment.brands as unknown as {
    name?: string;
    business_email?: string;
  } | null;
  const campRel = payment.campaigns as unknown as {
    name?: string;
    format_key?: string;
    start_date?: string;
    end_date?: string;
  } | null;
  const profRel = payment.profiles as unknown as {
    full_name?: string;
    email?: string;
  } | null;

  const invoiceNo = escapeHtml(
    payment.invoice_number ?? `INV-${payment.id.slice(0, 8).toUpperCase()}`
  );
  const formattedTotal = escapeHtml(
    formatAdCurrency(payment.amount_cents, payment.currency ?? "USD")
  );
  const formatLabel = escapeHtml(
    FORMAT_LABELS[(campRel?.format_key as AdFormatKey) ?? "featured_brand"] ??
      "Advertising Placement"
  );

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>BRANDORA Invoice ${invoiceNo}</title>
<style>
  body { font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; background: #F5F6F8; color: #111111; margin: 0; padding: 32px; }
  .card { max-width: 720px; margin: 0 auto; background: #ffffff; border: 1px solid #E2E5EB; border-radius: 16px; padding: 36px; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #E2E5EB; padding-bottom: 20px; margin-bottom: 24px; }
  .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.04em; }
  .meta { font-size: 13px; color: #6B7280; text-align: right; }
  table { width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px; }
  th, td { text-align: left; padding: 12px 8px; border-bottom: 1px solid #ECEEF2; }
  th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #6B7280; }
  .total { font-size: 18px; font-weight: 700; text-align: right; margin-top: 16px; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #EEF2FF; color: #315CF5; text-transform: uppercase; }
</style>
</head>
<body>
  <div class="card">
    <div class="top">
      <div>
        <div class="brand">BRANDORA</div>
        <div style="font-size:12px;color:#6B7280;margin-top:4px;">Global Brand Discovery &amp; Advertising Receipt</div>
      </div>
      <div class="meta">
        <div><strong>${invoiceNo}</strong></div>
        <div>Issued: ${escapeHtml(String(payment.created_at).slice(0, 10))}</div>
        <div style="margin-top:6px;"><span class="badge">${escapeHtml(payment.status)}</span></div>
      </div>
    </div>
    <div style="font-size:14px;line-height:1.6;">
      <div><strong>Billed To:</strong> ${escapeHtml(brandRel?.name ?? profRel?.full_name ?? "Advertiser")}</div>
      <div style="color:#6B7280;">${escapeHtml(brandRel?.business_email || profRel?.email || "")}</div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Campaign</th>
          <th>Format</th>
          <th>Window</th>
          <th style="text-align:right;">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>${escapeHtml(campRel?.name ?? "Advertising Campaign")}</td>
          <td>${formatLabel}</td>
          <td>${escapeHtml(campRel?.start_date?.slice(0, 10) ?? "—")} to ${escapeHtml(campRel?.end_date?.slice(0, 10) ?? "—")}</td>
          <td style="text-align:right;">${formattedTotal}</td>
        </tr>
      </tbody>
    </table>
    <div class="total">Total (${escapeHtml(payment.currency ?? "USD")}): ${formattedTotal}</div>
    ${
      payment.status === "refunded"
        ? `<p style="margin-top:14px;color:#991B1B;font-size:13px;">Refunded: ${escapeHtml(formatAdCurrency(payment.refunded_amount_cents ?? payment.amount_cents, payment.currency ?? "USD"))} (${escapeHtml(payment.refund_reason ?? "Refund issued")})</p>`
        : ""
    }
  </div>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `inline; filename="${invoiceNo}.html"`,
    },
  });
}
