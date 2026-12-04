import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("audit.read");
  if (errorResponse || !supabase) return errorResponse!;

  const sinceDay = new Date(Date.now() - 86400 * 1000).toISOString();

  const [
    rulesRes,
    campaignsRes,
    accountsRes,
    txRes,
    followsRes,
    savedRes,
    collectionsRes,
    notifReadRes,
    notifTotalRes,
    sessionsRes,
  ] = await Promise.all([
    supabase.from("loyalty_rules").select("*").order("rule_key"),
    supabase.from("loyalty_campaigns").select("*").order("created_at", { ascending: false }),
    supabase
      .from("customer_loyalty_accounts")
      .select("*, profiles(email, full_name)")
      .order("points_balance", { ascending: false })
      .limit(50),
    supabase
      .from("loyalty_transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("favourites")
      .select("id", { count: "exact", head: true })
      .not("brand_id", "is", null),
    supabase
      .from("favourites")
      .select("id", { count: "exact", head: true })
      .not("product_id", "is", null),
    supabase.from("collections").select("id", { count: "exact", head: true }),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("is_read", true),
    supabase.from("notifications").select("id", { count: "exact", head: true }),
    supabase
      .from("discovery_events")
      .select("session_fingerprint")
      .limit(5000),
  ]);

  const txRows = txRes.data ?? [];
  const fpCounts = new Map<string, number>();
  for (const s of sessionsRes.data ?? []) {
    if (s.session_fingerprint) {
      fpCounts.set(s.session_fingerprint, (fpCounts.get(s.session_fingerprint) ?? 0) + 1);
    }
  }
  const repeatSessions = Array.from(fpCounts.values()).filter((c) => c > 1).length;

  // Detect high-velocity loyalty accumulation in last 24h for review
  const recentTxCounts = new Map<string, number>();
  for (const t of txRows) {
    if (t.created_at >= sinceDay && t.points_delta > 0) {
      recentTxCounts.set(t.user_id, (recentTxCounts.get(t.user_id) ?? 0) + 1);
    }
  }
  const suspiciousUsers = Array.from(recentTxCounts.entries())
    .filter(([, cnt]) => cnt >= 10)
    .map(([userId, claimsLast24h]) => ({ userId, claimsLast24h }));

  const notifTotal = notifTotalRes.count ?? 0;
  const notifRead = notifReadRes.count ?? 0;

  return NextResponse.json({
    rules: rulesRes.data ?? [],
    campaigns: campaignsRes.data ?? [],
    accounts: accountsRes.data ?? [],
    transactions: txRows,
    suspiciousUsers,
    analytics: {
      returningCustomers: repeatSessions,
      followedBrands: followsRes.count ?? 0,
      savedProducts: savedRes.count ?? 0,
      collectionsCreated: collectionsRes.count ?? 0,
      notificationReadRatePercent:
        notifTotal > 0 ? Number(((notifRead / notifTotal) * 100).toFixed(1)) : 0,
      loyaltyParticipants: (accountsRes.data ?? []).length,
      repeatSessions,
    },
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission("plans.manage");
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const target = String(body.target ?? "");

  if (target === "rule") {
    const ruleKey = String(body.ruleKey ?? "");
    const updates: Record<string, unknown> = { updated_by: session.userId };
    if (body.pointsValue !== undefined) {
      updates.points_value = Math.max(0, Number(body.pointsValue) || 0);
    }
    if (body.expiryDays !== undefined) {
      updates.expiry_days = Math.max(0, Number(body.expiryDays) || 0);
    }
    if (typeof body.isActive === "boolean") updates.is_active = body.isActive;

    const { data: updated, error } = await supabase
      .from("loyalty_rules")
      .update(updates)
      .eq("rule_key", ruleKey)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "loyalty_rule.update",
      entityType: "loyalty_rule",
      entityId: ruleKey,
      newValue: updates,
    });
    return NextResponse.json({ rule: updated });
  }

  if (target === "campaign") {
    const campaignKey = String(body.campaignKey ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "_");
    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();
    const pointsReward = Math.max(1, Number(body.pointsReward ?? 10) || 10);
    const isActive = body.isActive !== false;

    if (!campaignKey || !title) {
      return NextResponse.json({ error: "campaignKey and title required." }, { status: 400 });
    }

    const { data: upserted, error } = await supabase
      .from("loyalty_campaigns")
      .upsert(
        {
          campaign_key: campaignKey,
          title,
          description,
          points_reward: pointsReward,
          is_active: isActive,
          created_by: session.userId,
        },
        { onConflict: "campaign_key" }
      )
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "loyalty_campaign.upsert",
      entityType: "loyalty_campaign",
      entityId: campaignKey,
      newValue: { title, pointsReward, isActive },
    });
    return NextResponse.json({ campaign: upserted });
  }

  if (target === "account") {
    const userId = String(body.userId ?? "");
    const suspend = Boolean(body.isSuspended);
    const reason = String(body.reason ?? "").trim();

    const { data: updated, error } = await supabase
      .from("customer_loyalty_accounts")
      .update({
        is_suspended: suspend,
        suspension_reason: suspend ? reason || "Flagged by admin review" : null,
      })
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: suspend ? "loyalty_account.suspend" : "loyalty_account.restore",
      entityType: "customer_loyalty_account",
      entityId: userId,
      reason: reason || undefined,
    });
    return NextResponse.json({ account: updated });
  }

  return NextResponse.json({ error: "Unsupported loyalty admin target." }, { status: 400 });
}
