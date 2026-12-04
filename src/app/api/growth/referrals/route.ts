import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import { checkPublicRateLimit } from "@/lib/security/trust";
import { generateReferralCode } from "@/lib/growth/core";
import { awardLoyaltyPoints } from "@/lib/rewards/loyalty";

function computeFingerprint(request: Request): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const ua = request.headers.get("user-agent") ?? "unknown";
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256").update(`${day}:${ip}:${ua}`).digest("hex").slice(0, 32);
}

export async function GET(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");

  // Admin full overview mode
  if (scope === "admin") {
    const rbac = await requireAdminPermission("dashboard.read");
    if (rbac.errorResponse) return rbac.errorResponse;

    const [{ data: config }, { data: events }, { data: codes }] = await Promise.all([
      admin.from("referral_configs").select("*").limit(1).maybeSingle(),
      admin
        .from("referral_events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      admin
        .from("referral_codes")
        .select("id, owner_id, code, clicks_count, is_active, created_at")
        .order("clicks_count", { ascending: false })
        .limit(50),
    ]);

    return NextResponse.json({
      config,
      events: events ?? [],
      topCodes: codes ?? [],
    });
  }

  // Ensure the signed-in user/brand has an active unique referral code
  let { data: myCode } = await supabase
    .from("referral_codes")
    .select("*")
    .eq("owner_id", session.userId)
    .maybeSingle();

  if (!myCode) {
    const candidate = generateReferralCode(session.userId);
    const { data: inserted } = await admin
      .from("referral_codes")
      .upsert(
        { owner_id: session.userId, code: candidate, is_active: true },
        { onConflict: "owner_id" }
      )
      .select("*")
      .single();
    myCode = inserted;
  }

  const [{ data: config }, { data: history }] = await Promise.all([
    supabase.from("referral_configs").select("*").limit(1).maybeSingle(),
    supabase
      .from("referral_events")
      .select("id, conversion_type, reward_cents, status, rejection_reason, created_at")
      .eq("referrer_id", session.userId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const siteOrigin = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || new URL(request.url).origin
  ).replace(/\/+$/, "");

  const rows = history ?? [];
  const totalRewardedCents = rows
    .filter((r) => r.status === "rewarded" || r.status === "qualified")
    .reduce((sum, r) => sum + (r.reward_cents ?? 0), 0);

  return NextResponse.json({
    config,
    referralCode: myCode?.code ?? null,
    referralLink: myCode?.code ? `${siteOrigin}/auth?ref=${encodeURIComponent(myCode.code)}` : null,
    clicksCount: myCode?.clicks_count ?? 0,
    totalReferrals: rows.length,
    qualifiedCount: rows.filter((r) => r.status === "qualified" || r.status === "rewarded").length,
    rejectedFraudCount: rows.filter((r) => r.status === "rejected_fraud").length,
    totalRewardedCents,
    history: rows,
  });
}

export async function POST(request: Request) {
  const fp = computeFingerprint(request);
  if (!checkPublicRateLimit(`referral:${fp}`, 20, 60 * 1000)) {
    return NextResponse.json({ error: "Referral rate limit exceeded." }, { status: 429 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action = String(body.action ?? "track_click");
  const code = String(body.code ?? "").trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: "Referral code is required." }, { status: 400 });
  }

  const { data: codeRow } = await admin
    .from("referral_codes")
    .select("*")
    .eq("code", code)
    .eq("is_active", true)
    .maybeSingle();

  if (!codeRow) {
    return NextResponse.json({ error: "Invalid or inactive referral code." }, { status: 404 });
  }

  if (action === "track_click") {
    await admin
      .from("referral_codes")
      .update({ clicks_count: (codeRow.clicks_count ?? 0) + 1 })
      .eq("id", codeRow.id);
    return NextResponse.json({ tracked: true, code: codeRow.code });
  }

  if (action === "redeem") {
    const { session } = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Authentication required to redeem referral." }, { status: 401 });
    }

    // Fraud Guard 1: Prevent self-referrals
    if (codeRow.owner_id === session.userId) {
      return NextResponse.json(
        { error: "Self-referrals are blocked by fraud prevention policy." },
        { status: 403 }
      );
    }

    const { data: config } = await admin
      .from("referral_configs")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (config && !config.is_active) {
      return NextResponse.json(
        { error: "Referral program is currently paused." },
        { status: 409 }
      );
    }

    // Fraud Guard 2: Device-fingerprint velocity check (max 2 claims per fingerprint/day)
    const sinceDay = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: fpClaims } = await admin
      .from("referral_events")
      .select("id", { count: "exact", head: true })
      .eq("device_fingerprint", fp)
      .gte("created_at", sinceDay);

    const { count: referrerTotal } = await admin
      .from("referral_events")
      .select("id", { count: "exact", head: true })
      .eq("referrer_id", codeRow.owner_id)
      .in("status", ["qualified", "rewarded"]);

    let status: "pending" | "qualified" | "rejected_fraud" = "pending";
    let rejectionReason: string | null = null;

    if ((fpClaims ?? 0) >= 2) {
      status = "rejected_fraud";
      rejectionReason = "Multiple referral claims from the same device fingerprint in 24h.";
    } else if (config && (referrerTotal ?? 0) >= config.max_rewards_per_user) {
      status = "rejected_fraud";
      rejectionReason = "Referrer exceeded configured maximum reward cap.";
    }

    const conversionType = String(body.conversionType ?? "registration");
    const allowedConv = ["registration", "brand_verified", "subscription_paid", "first_purchase"];

    const { data: eventRow, error } = await admin
      .from("referral_events")
      .insert({
        referral_code_id: codeRow.id,
        referrer_id: codeRow.owner_id,
        referred_user_id: session.userId,
        device_fingerprint: fp,
        conversion_type: allowedConv.includes(conversionType) ? conversionType : "registration",
        reward_cents: status === "rejected_fraud" ? 0 : config?.referrer_reward_cents ?? 1000,
        status,
        rejection_reason: rejectionReason,
      })
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "A referral has already been credited for your account." },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ event: eventRow }, { status: 201 });
  }

  return NextResponse.json({ error: "Unsupported referral action." }, { status: 400 });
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

  const target = String(body.target ?? "config");

  if (target === "config") {
    const referrerRewardCents = Math.max(0, Number(body.referrerRewardCents ?? 1000));
    const refereeRewardCents = Math.max(0, Number(body.refereeRewardCents ?? 500));
    const maxRewardsPerUser = Math.max(1, Number(body.maxRewardsPerUser ?? 25));
    const requireVerifiedReferee = body.requireVerifiedReferee !== false;
    const isActive = body.isActive !== false;

    const { data: existing } = await supabase
      .from("referral_configs")
      .select("id")
      .limit(1)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Referral config missing." }, { status: 404 });
    }

    const { data: updated, error } = await supabase
      .from("referral_configs")
      .update({
        referrer_reward_cents: referrerRewardCents,
        referee_reward_cents: refereeRewardCents,
        max_rewards_per_user: maxRewardsPerUser,
        require_verified_referee: requireVerifiedReferee,
        is_active: isActive,
        updated_by: session.userId,
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    if ((status === "qualified" || status === "rewarded") && updated?.referrer_id) {
      await awardLoyaltyPoints({
        userId: updated.referrer_id,
        ruleKey: "eligible_referral",
        idempotencyKey: `referral:${updated.id}`,
        sourceEntityId: updated.id,
        notes: "Qualified referral reward",
      });
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "referral_config.update",
      entityType: "referral_config",
      entityId: existing.id,
      newValue: { referrerRewardCents, refereeRewardCents, maxRewardsPerUser, isActive },
    });

    return NextResponse.json({ config: updated });
  }

  if (target === "event") {
    const eventId = String(body.eventId ?? "");
    const status = String(body.status ?? "");
    const reason = String(body.reason ?? "").trim();
    if (!eventId || !["qualified", "rewarded", "rejected_fraud"].includes(status)) {
      return NextResponse.json({ error: "Valid eventId and status required." }, { status: 400 });
    }

    const { data: updated, error } = await supabase
      .from("referral_events")
      .update({
        status,
        rejection_reason: status === "rejected_fraud" ? reason || "Flagged by admin review" : null,
        reviewed_by: session.userId,
      })
      .eq("id", eventId)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    if ((status === "qualified" || status === "rewarded") && updated?.referrer_id) {
      await awardLoyaltyPoints({
        userId: updated.referrer_id,
        ruleKey: "eligible_referral",
        idempotencyKey: `referral:${updated.id}`,
        sourceEntityId: updated.id,
        notes: "Qualified referral reward",
      });
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `referral_event.${status}`,
      entityType: "referral_event",
      entityId: eventId,
      newValue: { status },
      reason: reason || undefined,
    });

    return NextResponse.json({ event: updated });
  }

  return NextResponse.json({ error: "Unsupported patch target." }, { status: 400 });
}
