import { NextResponse } from "next/server";
import { requireAdvertiserAccess } from "@/lib/advertising/auth";

export async function GET(request: Request) {
  const { errorResponse, context } = await requireAdvertiserAccess();
  if (errorResponse || !context) return errorResponse!;
  const { session, supabase } = context;

  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get("brandId");

  let query = supabase
    .from("payments")
    .select(
      "id, user_id, brand_id, campaign_id, amount_cents, currency, payment_type, status, provider, invoice_number, refunded_amount_cents, refund_reason, paid_at, refunded_at, created_at, campaigns(id, name, format_key), brands(id, name)"
    )
    .eq("payment_type", "advertising")
    .order("created_at", { ascending: false })
    .limit(50);

  if (session.role !== "admin") {
    query = query.eq("user_id", session.userId);
  }
  if (brandId) {
    query = query.eq("brand_id", brandId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ payments: data ?? [] });
}
