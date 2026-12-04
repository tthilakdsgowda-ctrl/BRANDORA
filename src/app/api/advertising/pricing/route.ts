import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ALLOWED_AD_CURRENCIES,
  DEFAULT_AD_PRICING,
  type AdFormatKey,
} from "@/lib/advertising/config";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";

const VALID_PLACEMENTS = new Set([
  "homepage",
  "category",
  "brand",
  "product",
  "search",
  "community",
  "country",
  "business_network",
]);

const VALID_PRICING_MODELS = new Set(["flat_rate", "cpc", "cpm"]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const includeInactive = searchParams.get("all") === "true";

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({
      pricing: DEFAULT_AD_PRICING,
      source: "default",
      currencies: ALLOWED_AD_CURRENCIES,
    });
  }

  let query = supabase
    .from("ad_pricing_configs")
    .select("*")
    .order("sort_order", { ascending: true });

  if (!includeInactive) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;
  if (error || !data || data.length === 0) {
    return NextResponse.json({
      pricing: DEFAULT_AD_PRICING,
      source: "default",
      currencies: ALLOWED_AD_CURRENCIES,
    });
  }

  return NextResponse.json({
    pricing: data,
    source: "database",
    currencies: ALLOWED_AD_CURRENCIES,
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "pricing.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const formatKey = String(body.formatKey ?? "") as AdFormatKey;
  if (!DEFAULT_AD_PRICING.some((p) => p.format_key === formatKey)) {
    return NextResponse.json(
      { error: "Unsupported advertising formatKey." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.basePriceDollars === "number" || typeof body.basePriceCents === "number") {
    const cents =
      typeof body.basePriceCents === "number"
        ? Math.round(body.basePriceCents)
        : Math.round(Number(body.basePriceDollars) * 100);
    if (!Number.isFinite(cents) || cents < 500) {
      return NextResponse.json(
        { error: "Base price must be at least $5 (500 cents)." },
        { status: 400 }
      );
    }
    updates.base_price_cents = cents;
  }

  if (typeof body.pricingModel === "string" && VALID_PRICING_MODELS.has(body.pricingModel)) {
    updates.pricing_model = body.pricingModel;
  }

  if (typeof body.cpcCents === "number" && Number.isFinite(body.cpcCents) && body.cpcCents >= 1) {
    updates.cpc_cents = Math.round(body.cpcCents);
  }

  if (typeof body.cpmCents === "number" && Number.isFinite(body.cpmCents) && body.cpmCents >= 10) {
    updates.cpm_cents = Math.round(body.cpmCents);
  }

  if (typeof body.minBudgetCents === "number" && Number.isFinite(body.minBudgetCents) && body.minBudgetCents >= 500) {
    updates.min_budget_cents = Math.round(body.minBudgetCents);
  }

  if (typeof body.minDurationDays === "number" && body.minDurationDays >= 1) {
    updates.min_duration_days = Math.round(body.minDurationDays);
  }

  if (typeof body.maxDurationDays === "number" && body.maxDurationDays >= 1) {
    updates.max_duration_days = Math.round(body.maxDurationDays);
  }

  if (typeof body.inventoryLimit === "number" && body.inventoryLimit >= 1 && body.inventoryLimit <= 50) {
    updates.inventory_limit = Math.round(body.inventoryLimit);
  }

  if (body.countryPricingOverrides && typeof body.countryPricingOverrides === "object") {
    const cleaned: Record<string, number> = {};
    for (const [k, v] of Object.entries(body.countryPricingOverrides as Record<string, unknown>)) {
      const val = Math.round(Number(v));
      if (k.trim() && Number.isFinite(val) && val >= 500) {
        cleaned[k.trim().toUpperCase()] = val;
      }
    }
    updates.country_pricing_overrides = cleaned;
  }

  if (typeof body.currency === "string") {
    const cur = body.currency.toUpperCase();
    if (!(ALLOWED_AD_CURRENCIES as readonly string[]).includes(cur)) {
      return NextResponse.json(
        { error: `Currency must be one of ${ALLOWED_AD_CURRENCIES.join(", ")}.` },
        { status: 400 }
      );
    }
    updates.currency = cur;
  }

  if (typeof body.placement === "string") {
    if (!VALID_PLACEMENTS.has(body.placement)) {
      return NextResponse.json(
        { error: "Invalid placement target." },
        { status: 400 }
      );
    }
    updates.placement = body.placement;
  }

  if (typeof body.label === "string" && body.label.trim().length >= 2) {
    updates.label = body.label.trim();
  }
  if (typeof body.description === "string") {
    updates.description = body.description.trim();
  }
  if (typeof body.isActive === "boolean") {
    updates.is_active = body.isActive;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid pricing fields provided." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("ad_pricing_configs")
    .update(updates)
    .eq("format_key", formatKey)
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Pricing configuration update failed." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "advertising.pricing_updated",
    entityType: "ad_pricing_configs",
    entityId: data.id,
    newValue: updates,
  });

  return NextResponse.json({ pricing: data });
}
