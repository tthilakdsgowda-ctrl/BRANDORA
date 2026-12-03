import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";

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
    .from("recently_viewed")
    .select("id, brand_id, product_id, viewed_at")
    .eq("user_id", session.userId)
    .order("viewed_at", { ascending: false })
    .limit(24);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ recentlyViewed: data ?? [] });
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

  // Respect user privacy consent for viewing history
  const { data: profile } = await supabase
    .from("profiles")
    .select("privacy_consent")
    .eq("id", session.userId)
    .single();

  const consent = profile?.privacy_consent as { recently_viewed?: boolean } | null;
  if (consent && consent.recently_viewed === false) {
    return NextResponse.json({
      recorded: false,
      reason: "Disabled by user privacy preference.",
    });
  }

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

  // Upsert deduplicates per user+brand or user+product to avoid excessive tracking
  const conflictTarget = brandId ? "user_id,brand_id" : "user_id,product_id";
  const { error } = await supabase.from("recently_viewed").upsert(
    {
      user_id: session.userId,
      brand_id: brandId,
      product_id: productId,
      viewed_at: new Date().toISOString(),
    },
    { onConflict: conflictTarget }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ recorded: true });
}

export async function DELETE() {
  const { errorResponse, session } = await requireRole([
    "customer",
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { error } = await supabase
    .from("recently_viewed")
    .delete()
    .eq("user_id", session.userId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ cleared: true });
}
