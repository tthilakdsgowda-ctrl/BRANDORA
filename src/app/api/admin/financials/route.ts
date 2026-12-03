import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { DEFAULT_SUBSCRIPTION_PLANS } from "@/lib/payments/providerRouter";

export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole(["admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const period = searchParams.get("period") ?? "monthly";

  const days =
    period === "daily"
      ? 1
      : period === "weekly"
      ? 7
      : period === "yearly"
      ? 365
      : period === "all"
      ? null
      : 30;
  const sinceIso = days
    ? new Date(Date.now() - days * 86400 * 1000).toISOString()
    : null;

  let txQ = supabase
    .from("payments")
    .select(
      "id, user_id, brand_id, campaign_id, amount_cents, subtotal_cents, tax_cents, currency, payment_type, status, provider, invoice_number, refunded_amount_cents, refund_reason, created_at, profiles(email), brands(name), campaigns(name)"
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (sinceIso) {
    txQ = txQ.gte("created_at", sinceIso);
  }

  const [txRes, subsRes, plansRes, taxRes] = await Promise.all([
    txQ,
    supabase
      .from("subscriptions")
      .select("id, brand_id, plan, status, billing_cycle, provider, current_period_end, brands(name)")
      .order("created_at", { ascending: false }),
    supabase
      .from("subscription_plans")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase.from("tax_settings").select("*").limit(1).maybeSingle(),
  ]);

  const txs = txRes.data ?? [];
  const subs = subsRes.data ?? [];

  const succeeded = txs.filter((t) => t.status === "succeeded");
  const failed = txs.filter((t) => t.status === "failed");
  const pending = txs.filter((t) => t.status === "pending");
  const refunded = txs.filter((t) => t.status === "refunded");

  const sumCents = (list: typeof txs) =>
    list.reduce((acc, row) => acc + (row.amount_cents ?? 0), 0);

  const subscriptionRevenueCents = sumCents(
    succeeded.filter((t) => t.payment_type === "subscription")
  );
  const advertisingRevenueCents = sumCents(
    succeeded.filter((t) => t.payment_type === "advertising")
  );
  const affiliateRevenueCents = sumCents(
    succeeded.filter((t) => t.payment_type === "affiliate")
  );
  const totalRevenueCents =
    subscriptionRevenueCents + advertisingRevenueCents + affiliateRevenueCents;

  const refundedTotalCents = refunded.reduce(
    (acc, row) => acc + (row.refunded_amount_cents || row.amount_cents || 0),
    0
  );

  return NextResponse.json({
    period,
    metrics: {
      totalRevenueCents,
      subscriptionRevenueCents,
      advertisingRevenueCents,
      affiliateRevenueCents,
      refundedTotalCents,
      activeSubscriptionsCount: subs.filter((s) => s.status === "active").length,
      successfulPaymentsCount: succeeded.length,
      failedPaymentsCount: failed.length,
      pendingTransactionsCount: pending.length,
      refundsCount: refunded.length,
    },
    transactions: txs,
    subscriptions: subs,
    plans:
      plansRes.data && plansRes.data.length > 0
        ? plansRes.data
        : DEFAULT_SUBSCRIPTION_PLANS,
    taxSettings: taxRes.data ?? null,
  });
}
