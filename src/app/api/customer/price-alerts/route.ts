import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";

export async function GET() {
  const { errorResponse, session } = await requireRole(["customer", "brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { data: alerts, error } = await supabase
    .from("price_alert_subscriptions")
    .select("*, product:products(id, slug, title, price_cents, currency, availability, official_store_url)")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const prodIds = (alerts ?? []).map((a) => a.product_id);
  let priceHistory: unknown[] = [];
  if (prodIds.length > 0) {
    const { data: hist } = await supabase
      .from("product_history")
      .select("id, product_id, previous_price_cents, new_price_cents, previous_availability, new_availability, synced_at")
      .in("product_id", prodIds)
      .order("synced_at", { ascending: false })
      .limit(40);
    priceHistory = hist ?? [];
  }

  return NextResponse.json({
    alerts: alerts ?? [],
    priceHistory,
  });
}

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole(["customer", "brand_owner", "admin"]);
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
  if (!productId) {
    return NextResponse.json({ error: "productId is required." }, { status: 400 });
  }

  const targetPriceCents =
    body.targetPriceDollars !== undefined && body.targetPriceDollars !== ""
      ? Math.max(0, Math.round(Number(body.targetPriceDollars) * 100))
      : null;

  const { data: alert, error } = await supabase
    .from("price_alert_subscriptions")
    .upsert(
      {
        user_id: session.userId,
        product_id: productId,
        target_price_cents: targetPriceCents,
        notify_any_drop: body.notifyAnyDrop !== false,
        notify_availability: body.notifyAvailability !== false,
        is_active: true,
      },
      { onConflict: "user_id,product_id" }
    )
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ alert }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { errorResponse, session } = await requireRole(["customer", "brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "Alert id required." }, { status: 400 });

  const updates: Record<string, unknown> = {};
  if (typeof body.isActive === "boolean") updates.is_active = body.isActive;
  if (typeof body.notifyAnyDrop === "boolean") updates.notify_any_drop = body.notifyAnyDrop;
  if (typeof body.notifyAvailability === "boolean") {
    updates.notify_availability = body.notifyAvailability;
  }
  if (body.targetPriceDollars !== undefined) {
    updates.target_price_cents =
      body.targetPriceDollars === "" || body.targetPriceDollars === null
        ? null
        : Math.max(0, Math.round(Number(body.targetPriceDollars) * 100));
  }

  const { data: updated, error } = await supabase
    .from("price_alert_subscriptions")
    .update(updates)
    .eq("id", id)
    .eq("user_id", session.userId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ alert: updated });
}

export async function DELETE(request: Request) {
  const { errorResponse, session } = await requireRole(["customer", "brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id query param required." }, { status: 400 });

  const { error } = await supabase
    .from("price_alert_subscriptions")
    .delete()
    .eq("id", id)
    .eq("user_id", session.userId);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ removed: true });
}
