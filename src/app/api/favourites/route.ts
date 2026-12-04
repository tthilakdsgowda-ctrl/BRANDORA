import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { awardLoyaltyPoints } from "@/lib/rewards/loyalty";

export async function GET() {
  const { errorResponse, session } = await requireRole([
    "customer",
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { data, error } = await supabase
    .from("favourites")
    .select("id, brand_id, product_id, created_at, brands(*), products(*)")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ favourites: data ?? [] });
}

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole([
    "customer",
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const brandId = typeof body.brandId === "string" ? body.brandId : null;
  const productId = typeof body.productId === "string" ? body.productId : null;

  if (Boolean(brandId) === Boolean(productId)) {
    return NextResponse.json(
      { error: "Provide exactly one of brandId or productId." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("favourites")
    .insert({
      user_id: session.userId,
      brand_id: brandId,
      product_id: productId,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "Already followed or saved." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  let rewardResult = null;
  if (brandId) {
    rewardResult = await awardLoyaltyPoints({
      userId: session.userId,
      ruleKey: "brand_follow",
      idempotencyKey: `follow:${session.userId}:${brandId}`,
      sourceEntityId: brandId,
      notes: "Followed a brand on BRANDORA",
    });
  } else if (productId) {
    await supabase.from("price_alert_subscriptions").upsert(
      {
        user_id: session.userId,
        product_id: productId,
        notify_any_drop: true,
        notify_availability: true,
        is_active: true,
      },
      { onConflict: "user_id,product_id", ignoreDuplicates: true }
    );
  }

  return NextResponse.json({ favourite: data, reward: rewardResult }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { errorResponse, session } = await requireRole([
    "customer",
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get("brandId");
  const productId = searchParams.get("productId");

  if (Boolean(brandId) === Boolean(productId)) {
    return NextResponse.json(
      { error: "Provide exactly one of brandId or productId query params." },
      { status: 400 }
    );
  }

  let query = supabase
    .from("favourites")
    .delete()
    .eq("user_id", session.userId);
  if (brandId) query = query.eq("brand_id", brandId);
  if (productId) query = query.eq("product_id", productId);

  const { error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ deleted: true });
}
