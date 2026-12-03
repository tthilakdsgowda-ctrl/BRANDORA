import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { formatAdCurrency } from "@/lib/advertising/config";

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

  const [{ data: payment, error }, { data: taxSettings }] = await Promise.all([
    supabase
      .from("payments")
      .select(
        "*, brands(name, country, business_email, official_url), campaigns(name, format_key, start_date, end_date), profiles(full_name, email)"
      )
      .eq("id", id)
      .single(),
    supabase.from("tax_settings").select("*").limit(1).maybeSingle(),
  ]);

  if (error || !payment) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  }
  if (payment.user_id !== session.userId && session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  if (format === "json") {
    return NextResponse.json({ invoice: payment, taxSettings });
  }

  const brandRel = payment.brands as unknown as {
    name?: string;
    country?: string;
    business_email?: string;
  } | null;
  const campRel = payment.campaigns as unknown as {
    name?: string;
  } | null;
  const profRel = payment.profiles as unknown as {
    full_name?: string;
    email?: string;
  } | null;

  const currency = payment.currency ?? "USD";
  const subtotalCents = payment.subtotal_cents ?? payment.amount_cents;
  const taxCents = payment.tax_cents ?? 0;
  const taxRatePercent = ((payment.tax_rate_bps ?? 0) / 100).toFixed(2);
  const invoiceNo = escapeHtml(
    payment.invoice_number ?? `INV-${payment.id.slice(0, 8).toUpperCase()}`
  );
  const businessName = escapeHtml(
    taxSettings?.business_name ?? "BRANDORA Global Inc."
  );
  const businessAddress = escapeHtml(
    taxSettings?.business_address ?? "Global Brand Discovery Platform"
  );
  const taxName = escapeHtml(taxSettings?.tax_name ?? "Tax");
  const taxIdText = taxSettings?.tax_id_value
    ? `${escapeHtml(taxSettings.tax_id_label ?? "Tax ID")}: ${escapeHtml(taxSettings.tax_id_value)}`
    : "";

  const lineDesc =
    payment.payment_type === "subscription"
      ? `BRANDORA ${(payment.target_plan ?? "PRO").toUpperCase()} Subscription (${payment.billing_cycle ?? "monthly"})`
      : campRel?.name
      ? `Advertising Campaign: ${campRel.name}`
      : `BRANDORA ${payment.payment_type}`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>BRANDORA Invoice ${invoiceNo}</title>
<style>
  body { font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; background: #F5F6F8; color: #111111; margin: 0; padding: 32px; }
  .card { max-width: 740px; margin: 0 auto; background: #ffffff; border: 1px solid #E2E5EB; border-radius: 16px; padding: 36px; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #E2E5EB; padding-bottom: 20px; margin-bottom: 24px; }
  .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.04em; }
  .meta { font-size: 13px; color: #6B7280; text-align: right; }
  .cols { display: flex; justify-content: space-between; gap: 24px; margin-bottom: 20px; font-size: 13px; line-height: 1.6; }
  table { width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px; }
  th, td { text-align: left; padding: 12px 8px; border-bottom: 1px solid #ECEEF2; }
  th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #6B7280; }
  .totals { margin-left: auto; max-width: 280px; font-size: 13.5px; }
  .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
  .grand { border-top: 1px solid #E2E5EB; margin-top: 6px; padding-top: 8px; font-size: 16px; font-weight: 700; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #EEF2FF; color: #315CF5; text-transform: uppercase; }
</style>
</head>
<body>
  <div class="card">
    <div class="top">
      <div>
        <div class="brand">${businessName}</div>
        <div style="font-size:12px;color:#6B7280;margin-top:4px;">${businessAddress}</div>
        ${taxIdText ? `<div style="font-size:12px;color:#6B7280;">${taxIdText}</div>` : ""}
      </div>
      <div class="meta">
        <div><strong>Invoice ${invoiceNo}</strong></div>
        <div>Date: ${escapeHtml(String(payment.paid_at ?? payment.created_at).slice(0, 10))}</div>
        <div>Provider: ${escapeHtml(String(payment.provider ?? "stripe").toUpperCase())}</div>
        <div style="margin-top:6px;"><span class="badge">${escapeHtml(payment.status)}</span></div>
      </div>
    </div>
    <div class="cols">
      <div>
        <div style="font-size:11px;text-transform:uppercase;color:#6B7280;font-weight:600;">Customer / Business</div>
        <div><strong>${escapeHtml(brandRel?.name ?? profRel?.full_name ?? "Customer")}</strong></div>
        <div>${escapeHtml(brandRel?.business_email || profRel?.email || "")}</div>
        <div>${escapeHtml(brandRel?.country ?? "")}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;text-transform:uppercase;color:#6B7280;font-weight:600;">Reference</div>
        <div style="font-family:monospace;">${escapeHtml(payment.provider_reference ?? payment.id)}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th>Purpose</th>
          <th style="text-align:right;">Amount (${escapeHtml(currency)})</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>${escapeHtml(lineDesc)}</td>
          <td style="text-transform:capitalize;">${escapeHtml(payment.payment_type)}</td>
          <td style="text-align:right;">${escapeHtml(formatAdCurrency(subtotalCents, currency))}</td>
        </tr>
      </tbody>
    </table>
    <div class="totals">
      <div><span>Subtotal</span><span>${escapeHtml(formatAdCurrency(subtotalCents, currency))}</span></div>
      <div><span>${taxName} (${taxRatePercent}%)</span><span>${escapeHtml(formatAdCurrency(taxCents, currency))}</span></div>
      <div class="grand"><span>Total (${escapeHtml(currency)})</span><span>${escapeHtml(formatAdCurrency(payment.amount_cents, currency))}</span></div>
    </div>
    <p style="margin-top:24px;font-size:11px;color:#6B7280;">
      Tax Disclaimer: Tax rates displayed on this invoice reflect platform administrator settings. Obtain professional tax guidance before production filing.
    </p>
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
