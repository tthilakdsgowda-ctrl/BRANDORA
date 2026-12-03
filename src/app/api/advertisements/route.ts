import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Serves strictly approved, paid, non-paused, and currently active SPONSORED advertisements.
 * Never mixed into organic search or discovery rankings.
 * Returns empty advertisements list cleanly when Supabase is not configured.
 */
export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ advertisements: [], configured: false });
  }

  const { searchParams } = new URL(request.url);
  const placement = searchParams.get("placement");
  const format = searchParams.get("format");
  const categoryId = searchParams.get("categoryId");

  const nowIso = new Date().toISOString();

  let query = supabase
    .from("advertisements")
    .select(
      "id, campaign_id, brand_id, format, placement, headline, description, cta_label, creative_url, target_url, is_sponsored, target_category_id, target_product_id, brands(id, slug, name, tagline, country, logo_url), campaigns!inner(id, start_date, end_date, campaign_status, approval_status, payment_status)"
    )
    .eq("approval_status", "approved")
    .eq("is_sponsored", true)
    .eq("is_paused", false)
    .eq("campaigns.approval_status", "approved")
    .eq("campaigns.payment_status", "confirmed")
    .eq("campaigns.campaign_status", "active")
    .lte("campaigns.start_date", nowIso)
    .gte("campaigns.end_date", nowIso)
    .limit(6);

  if (placement) {
    query = query.eq("placement", placement);
  }
  if (format) {
    query = query.eq("format", format);
  }
  if (categoryId) {
    query = query.eq("target_category_id", categoryId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ advertisements: data ?? [], configured: true });
}
