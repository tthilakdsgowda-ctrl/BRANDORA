import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface BrandSubscriptionStatus {
  plan: "free" | "pro" | "business" | "premium" | "featured";
  status: string;
  productLimit: number;
  isProActive: boolean;
  billingCycle: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  provider: string;
  pendingPlan: string | null;
}

/**
 * Server-side subscription validation directly from PostgreSQL.
 * Paid tier features are active ONLY when plan is pro/business/premium/featured,
 * status is 'active', and current_period_end has not expired.
 */
export async function getBrandSubscription(
  supabase: SupabaseClient,
  brandId: string
): Promise<BrandSubscriptionStatus> {
  const { data } = await supabase
    .from("subscriptions")
    .select(
      "plan, status, product_limit, billing_cycle, current_period_end, cancel_at_period_end, provider, pending_plan"
    )
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) {
    return {
      plan: "free",
      status: "active",
      productLimit: 10,
      isProActive: false,
      billingCycle: "monthly",
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      provider: "free",
      pendingPlan: null,
    };
  }

  const isPaidTier = ["pro", "business", "premium", "featured"].includes(data.plan);
  const notExpired =
    !data.current_period_end ||
    new Date(data.current_period_end).getTime() > Date.now();
  const isProActive = isPaidTier && data.status === "active" && notExpired;

  const effectiveLimit = isProActive
    ? data.plan === "business"
      ? Math.max(data.product_limit ?? 1000, 1000)
      : Math.max(data.product_limit ?? 250, 250)
    : 10;

  return {
    plan: data.plan,
    status: !notExpired && isPaidTier && data.status === "active" ? "expired" : data.status,
    productLimit: effectiveLimit,
    isProActive,
    billingCycle: data.billing_cycle ?? "monthly",
    currentPeriodEnd: data.current_period_end ?? null,
    cancelAtPeriodEnd: Boolean(data.cancel_at_period_end),
    provider: data.provider ?? "free",
    pendingPlan: data.pending_plan ?? null,
  };
}

export async function recordAuditLog(
  supabase: SupabaseClient,
  params: {
    brandId: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  }
) {
  try {
    await supabase.rpc("record_audit_log", {
      p_brand_id: params.brandId,
      p_action: params.action,
      p_entity_type: params.entityType,
      p_entity_id: params.entityId ?? null,
      p_metadata: params.metadata ?? {},
    });
  } catch {
    // Non-blocking if migration has not been pushed yet.
  }
}

export async function dispatchNotification(params: {
  userId: string;
  type:
    | "brand_registration"
    | "verification_decision"
    | "product_moderation"
    | "advertising_approval"
    | "subscription_change"
    | "account_activity";
  title: string;
  message: string;
  linkUrl?: string;
}) {
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  try {
    await admin.from("notifications").insert({
      user_id: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      link_url: params.linkUrl ?? "/dashboard/brand",
    });
  } catch {
    // Non-blocking notification helper.
  }
}
