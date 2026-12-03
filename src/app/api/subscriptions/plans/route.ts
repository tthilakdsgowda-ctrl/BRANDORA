import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { DEFAULT_SUBSCRIPTION_PLANS } from "@/lib/payments/providerRouter";
import { recordAuditLog } from "@/lib/brand/serverHelpers";

const DEFAULT_TAX = {
  business_name: "BRANDORA Global Inc.",
  business_address: "Global Brand Discovery Platform",
  tax_id_label: "Tax / GST / VAT ID",
  tax_id_value: "",
  tax_name: "Tax",
  default_tax_rate_bps: 0,
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const includeInactive = searchParams.get("all") === "true";

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({
      plans: DEFAULT_SUBSCRIPTION_PLANS,
      taxSettings: DEFAULT_TAX,
      source: "default",
    });
  }

  let plansQ = supabase
    .from("subscription_plans")
    .select("*")
    .order("sort_order", { ascending: true });

  if (!includeInactive) {
    plansQ = plansQ.eq("is_active", true);
  }

  const [{ data: plans }, { data: tax }] = await Promise.all([
    plansQ,
    supabase.from("tax_settings").select("*").limit(1).maybeSingle(),
  ]);

  return NextResponse.json({
    plans: plans && plans.length > 0 ? plans : DEFAULT_SUBSCRIPTION_PLANS,
    taxSettings: tax ?? DEFAULT_TAX,
    source: plans && plans.length > 0 ? "database" : "default",
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session } = await requireRole(["admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Update tax settings if target === 'tax'
  if (body.target === "tax") {
    const taxUpdates: Record<string, unknown> = {};
    if (typeof body.businessName === "string" && body.businessName.trim()) {
      taxUpdates.business_name = body.businessName.trim();
    }
    if (typeof body.businessAddress === "string") {
      taxUpdates.business_address = body.businessAddress.trim();
    }
    if (typeof body.taxIdLabel === "string") {
      taxUpdates.tax_id_label = body.taxIdLabel.trim();
    }
    if (typeof body.taxIdValue === "string") {
      taxUpdates.tax_id_value = body.taxIdValue.trim();
    }
    if (typeof body.taxName === "string" && body.taxName.trim()) {
      taxUpdates.tax_name = body.taxName.trim();
    }
    if (body.defaultTaxRatePercent !== undefined) {
      const bps = Math.round(Number(body.defaultTaxRatePercent) * 100);
      if (!Number.isFinite(bps) || bps < 0 || bps > 5000) {
        return NextResponse.json(
          { error: "Tax rate must be between 0% and 50%." },
          { status: 400 }
        );
      }
      taxUpdates.default_tax_rate_bps = bps;
    }

    const { data: existingTax } = await supabase
      .from("tax_settings")
      .select("id")
      .limit(1)
      .maybeSingle();

    const { data: updatedTax, error: tErr } = existingTax
      ? await supabase
          .from("tax_settings")
          .update(taxUpdates)
          .eq("id", existingTax.id)
          .select()
          .single()
      : await supabase.from("tax_settings").insert(taxUpdates).select().single();

    if (tErr) {
      return NextResponse.json({ error: tErr.message }, { status: 400 });
    }

    await recordAuditLog(supabase, {
      brandId: null,
      action: "finance.tax_settings_updated",
      entityType: "tax_settings",
      metadata: taxUpdates,
    });

    return NextResponse.json({ taxSettings: updatedTax });
  }

  // Update subscription plan pricing & limits
  const planKey = String(body.planKey ?? "");
  if (!["free", "pro", "business"].includes(planKey)) {
    return NextResponse.json(
      { error: "planKey must be free, pro, or business." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (body.monthlyPriceDollars !== undefined) {
    const cents = Math.round(Number(body.monthlyPriceDollars) * 100);
    if (!Number.isFinite(cents) || cents < 0) {
      return NextResponse.json({ error: "Invalid monthly price." }, { status: 400 });
    }
    updates.monthly_price_cents = cents;
  }
  if (body.annualPriceDollars !== undefined) {
    const cents = Math.round(Number(body.annualPriceDollars) * 100);
    if (!Number.isFinite(cents) || cents < 0) {
      return NextResponse.json({ error: "Invalid annual price." }, { status: 400 });
    }
    updates.annual_price_cents = cents;
  }
  if (typeof body.currency === "string") {
    const cur = body.currency.toUpperCase();
    if (!["USD", "EUR", "GBP", "INR"].includes(cur)) {
      return NextResponse.json(
        { error: "Currency must be USD, EUR, GBP, or INR." },
        { status: 400 }
      );
    }
    updates.currency = cur;
  }
  if (body.productLimit !== undefined) {
    const limit = Math.round(Number(body.productLimit));
    if (!Number.isFinite(limit) || limit < 1) {
      return NextResponse.json(
        { error: "Product limit must be at least 1." },
        { status: 400 }
      );
    }
    updates.product_limit = limit;
  }
  if (typeof body.isActive === "boolean") {
    updates.is_active = body.isActive;
  }

  const { data: updatedPlan, error } = await supabase
    .from("subscription_plans")
    .update(updates)
    .eq("plan_key", planKey)
    .select()
    .single();

  if (error || !updatedPlan) {
    return NextResponse.json(
      { error: error?.message ?? "Plan update failed." },
      { status: 400 }
    );
  }

  await recordAuditLog(supabase, {
    brandId: null,
    action: "subscription.plan_pricing_updated",
    entityType: "subscription_plans",
    metadata: { planKey, ...updates },
  });

  return NextResponse.json({ plan: updatedPlan });
}
