import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";

export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole([
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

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
