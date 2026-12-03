import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const productId = searchParams.get("productId");
  if (!productId) {
    return NextResponse.json(
      { error: "productId query param is required." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("reviews")
    .select("id, rating, title, body, created_at, profiles(full_name)")
    .eq("product_id", productId)
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ reviews: data ?? [] });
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

  const productId = String(body.productId ?? "");
  const brandId = String(body.brandId ?? "");
  const rating = Number(body.rating);
  const title = String(body.title ?? "").trim();
  const reviewBody = String(body.body ?? "").trim();

  if (!productId || !brandId) {
    return NextResponse.json(
      { error: "productId and brandId are required." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json(
      { error: "Rating must be an integer between 1 and 5." },
      { status: 400 }
    );
  }
  if (title.length < 2 || reviewBody.length < 5) {
    return NextResponse.json(
      { error: "Title and review body are required." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("reviews")
    .insert({
      user_id: session.userId,
      product_id: productId,
      brand_id: brandId,
      rating,
      title,
      body: reviewBody,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ review: data }, { status: 201 });
}
