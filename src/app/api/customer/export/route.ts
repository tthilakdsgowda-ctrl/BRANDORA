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

  const [
    profileRes,
    favRes,
    colRes,
    recentRes,
    reviewsRes,
    notifRes,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, email, full_name, avatar_url, role, country, preferred_currency, preferred_language, interests, notification_preferences, privacy_consent, created_at"
      )
      .eq("id", session.userId)
      .single(),
    supabase
      .from("favourites")
      .select("id, brand_id, product_id, created_at")
      .eq("user_id", session.userId),
    supabase
      .from("collections")
      .select("id, name, description, created_at, collection_items(*)")
      .eq("user_id", session.userId),
    supabase
      .from("recently_viewed")
      .select("id, brand_id, product_id, viewed_at")
      .eq("user_id", session.userId),
    supabase
      .from("reviews")
      .select("id, product_id, rating, title, body, created_at")
      .eq("user_id", session.userId),
    supabase
      .from("notifications")
      .select("id, type, title, message, is_read, created_at")
      .eq("user_id", session.userId),
  ]);

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    platform: "BRANDORA",
    profile: profileRes.data ?? null,
    favourites: favRes.data ?? [],
    collections: colRes.data ?? [],
    recentlyViewed: recentRes.data ?? [],
    reviews: reviewsRes.data ?? [],
    notifications: notifRes.data ?? [],
  };

  return new NextResponse(JSON.stringify(exportPayload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="brandora-customer-data.json"',
    },
  });
}
