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

  let clicksQuery = supabase
    .from("clicks")
    .select("id, target_type, campaign_id", { count: "exact" });
  let impressionsQuery = supabase
    .from("impressions")
    .select("id, campaign_id", { count: "exact" });

  if (brandId) {
    clicksQuery = clicksQuery.eq("brand_id", brandId);
  }

  const [clicksRes, impRes] = await Promise.all([clicksQuery, impressionsQuery]);

  if (clicksRes.error || impRes.error) {
    return NextResponse.json(
      { error: clicksRes.error?.message ?? impRes.error?.message },
      { status: 400 }
    );
  }

  const totalClicks = clicksRes.count ?? 0;
  const totalImpressions = impRes.count ?? 0;
  const ctr =
    totalImpressions > 0
      ? Number(((totalClicks / totalImpressions) * 100).toFixed(2))
      : 0;

  return NextResponse.json({
    totalClicks,
    totalImpressions,
    ctrPercent: ctr,
  });
}
