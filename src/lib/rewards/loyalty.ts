import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";

export type LoyaltyRuleKey =
  | "profile_completion"
  | "brand_follow"
  | "eligible_referral"
  | "feedback_survey"
  | "eligible_campaign"
  | "reward_redemption"
  | "admin_adjustment";

export async function awardLoyaltyPoints(params: {
  userId: string;
  ruleKey: Exclude<LoyaltyRuleKey, "reward_redemption">;
  idempotencyKey: string;
  sourceEntityId?: string | null;
  notes?: string;
  overridePoints?: number;
}): Promise<{
  awarded: boolean;
  pointsDelta: number;
  balanceAfter?: number;
  reason?: string;
}> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { awarded: false, pointsDelta: 0, reason: "Supabase admin unconfigured." };

  // Ensure account exists and check fraud suspension
  let { data: account } = await admin
    .from("customer_loyalty_accounts")
    .select("*")
    .eq("user_id", params.userId)
    .maybeSingle();

  if (!account) {
    const { data: created } = await admin
      .from("customer_loyalty_accounts")
      .insert({ user_id: params.userId })
      .select("*")
      .single();
    account = created;
  }

  if (account?.is_suspended) {
    return { awarded: false, pointsDelta: 0, reason: "Loyalty account is suspended pending review." };
  }

  // Check rule configuration
  const { data: rule } = await admin
    .from("loyalty_rules")
    .select("*")
    .eq("rule_key", params.ruleKey)
    .maybeSingle();

  if (!rule || !rule.is_active) {
    return { awarded: false, pointsDelta: 0, reason: "Loyalty rule inactive or unavailable." };
  }

  // Enforce max lifetime claims per user for this rule
  if (rule.max_lifetime_claims !== null) {
    const { count } = await admin
      .from("loyalty_transactions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", params.userId)
      .eq("rule_key", params.ruleKey);

    if ((count ?? 0) >= rule.max_lifetime_claims) {
      return {
        awarded: false,
        pointsDelta: 0,
        reason: `Maximum claim limit (${rule.max_lifetime_claims}) reached for ${rule.display_name}.`,
      };
    }
  }

  const pointsDelta =
    params.overridePoints !== undefined ? Math.max(0, params.overridePoints) : rule.points_value;
  if (pointsDelta <= 0) {
    return { awarded: false, pointsDelta: 0, reason: "Zero points configured for rule." };
  }

  const newBalance = (account?.points_balance ?? 0) + pointsDelta;
  const expiresAt =
    rule.expiry_days > 0
      ? new Date(Date.now() + rule.expiry_days * 86400 * 1000).toISOString()
      : null;

  const { error: txErr } = await admin.from("loyalty_transactions").insert({
    user_id: params.userId,
    rule_key: params.ruleKey,
    points_delta: pointsDelta,
    balance_after: newBalance,
    idempotency_key: params.idempotencyKey,
    source_entity_id: params.sourceEntityId ?? null,
    status: "posted",
    expires_at: expiresAt,
    notes: params.notes ?? rule.display_name,
  });

  if (txErr) {
    if (txErr.code === "23505") {
      return { awarded: false, pointsDelta: 0, reason: "Duplicate reward already credited." };
    }
    return { awarded: false, pointsDelta: 0, reason: txErr.message };
  }

  await admin
    .from("customer_loyalty_accounts")
    .update({
      points_balance: newBalance,
      lifetime_earned: (account?.lifetime_earned ?? 0) + pointsDelta,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", params.userId);

  await dispatchMultiChannelNotification(admin, {
    userId: params.userId,
    type: "loyalty_reward",
    title: `+${pointsDelta} BRANDORA Points Earned`,
    message: params.notes || `${rule.display_name} credited to your loyalty balance.`,
    dedupeKey: `loyalty:${params.idempotencyKey}`,
  });

  return { awarded: true, pointsDelta, balanceAfter: newBalance };
}

export async function expireStaleLoyaltyPoints(userId: string): Promise<number> {
  const admin = createSupabaseAdminClient();
  if (!admin) return 0;

  const nowIso = new Date().toISOString();
  const { data: expiredGrants } = await admin
    .from("loyalty_transactions")
    .select("id, points_delta")
    .eq("user_id", userId)
    .eq("status", "posted")
    .gt("points_delta", 0)
    .lt("expires_at", nowIso);

  if (!expiredGrants || expiredGrants.length === 0) return 0;

  const { data: account } = await admin
    .from("customer_loyalty_accounts")
    .select("points_balance")
    .eq("user_id", userId)
    .maybeSingle();

  let runningBalance = account?.points_balance ?? 0;
  let totalExpired = 0;

  for (const grant of expiredGrants) {
    if (runningBalance <= 0) break;
    const deduct = Math.min(runningBalance, grant.points_delta);
    if (deduct <= 0) continue;
    runningBalance -= deduct;
    totalExpired += deduct;

    await admin.from("loyalty_transactions").insert({
      user_id: userId,
      rule_key: "admin_adjustment",
      points_delta: -deduct,
      balance_after: runningBalance,
      idempotency_key: `expire:${grant.id}`,
      source_entity_id: grant.id,
      status: "expired",
      notes: "Automatic expiry of points grant",
    });
  }

  if (totalExpired > 0) {
    await admin
      .from("customer_loyalty_accounts")
      .update({ points_balance: runningBalance, updated_at: nowIso })
      .eq("user_id", userId);
  }
  return totalExpired;
}

export async function redeemLoyaltyPoints(params: {
  userId: string;
  rewardKey: string;
}): Promise<{ redeemed: boolean; balanceAfter?: number; error?: string }> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { redeemed: false, error: "Supabase admin unconfigured." };

  await expireStaleLoyaltyPoints(params.userId);

  const [{ data: account }, { data: reward }] = await Promise.all([
    admin.from("customer_loyalty_accounts").select("*").eq("user_id", params.userId).maybeSingle(),
    admin.from("loyalty_rewards").select("*").eq("reward_key", params.rewardKey).eq("is_active", true).maybeSingle(),
  ]);

  if (!reward) return { redeemed: false, error: "Reward not found or inactive." };
  if (account?.is_suspended) return { redeemed: false, error: "Account loyalty privileges suspended." };

  const currentBal = account?.points_balance ?? 0;
  if (currentBal < reward.points_cost) {
    return {
      redeemed: false,
      error: `Insufficient points balance (${currentBal} / ${reward.points_cost} required).`,
    };
  }

  const nextBalance = currentBal - reward.points_cost;
  const idempotencyKey = `redeem:${params.userId}:${reward.reward_key}:${Date.now()}`;

  const { error: txErr } = await admin.from("loyalty_transactions").insert({
    user_id: params.userId,
    rule_key: "reward_redemption",
    points_delta: -reward.points_cost,
    balance_after: nextBalance,
    idempotency_key: idempotencyKey,
    source_entity_id: reward.reward_key,
    status: "redeemed",
    notes: `Redeemed: ${reward.title}`,
  });

  if (txErr) return { redeemed: false, error: txErr.message };

  await admin
    .from("customer_loyalty_accounts")
    .update({
      points_balance: nextBalance,
      lifetime_redeemed: (account?.lifetime_redeemed ?? 0) + reward.points_cost,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", params.userId);

  return { redeemed: true, balanceAfter: nextBalance };
}

export async function dispatchMultiChannelNotification(
  admin: SupabaseClient,
  params: {
    userId: string;
    type: string;
    title: string;
    message: string;
    dedupeKey?: string;
  }
): Promise<void> {
  const { data: profile } = await admin
    .from("profiles")
    .select("notification_preferences")
    .eq("id", params.userId)
    .maybeSingle();

  const prefs = (profile?.notification_preferences ?? {}) as Record<string, boolean>;
  if (prefs.all_paused === true) return;
  if (params.type === "brand_update" && prefs.brand_updates === false) return;
  if (params.type === "price_drop" && prefs.price_drops === false) return;
  if (params.type === "saved_availability" && prefs.saved_availability === false) return;

  await admin.from("notifications").upsert(
    {
      user_id: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      dedupe_key: params.dedupeKey ?? null,
    },
    { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }
  );

  if (prefs.email_notifications !== false) {
    const { data: profEmail } = await admin
      .from("profiles")
      .select("email")
      .eq("id", params.userId)
      .maybeSingle();
    if (profEmail?.email) {
      await admin.from("email_dispatches").insert({
        template_key: "verification_update",
        recipient_email: profEmail.email,
        category: "transactional",
        status: "queued",
        metadata: { type: params.type, title: params.title, message: params.message },
      });
    }
  }

  // Expo Mobile Push delivery (only if mobile push is not opted out and valid Expo tokens exist)
  if (prefs.mobile_push !== false) {
    const { data: tokens } = await admin
      .from("push_device_tokens")
      .select("expo_push_token")
      .eq("user_id", params.userId)
      .eq("is_active", true);

    const validTokens = (tokens ?? [])
      .map((t) => t.expo_push_token)
      .filter((t) => /^Expo(?:nent)?PushToken\[.+\]$/.test(t));

    if (validTokens.length > 0) {
      try {
        await fetch("https://exp.host/--/api/v2/push/send", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(
            validTokens.map((to) => ({
              to,
              sound: "default",
              title: params.title,
              body: params.message,
              data: { type: params.type },
            }))
          ),
        });
      } catch {
        // Non-blocking push failure
      }
    }
  }
}

export async function dispatchPriceDropAlertsForProduct(
  admin: SupabaseClient,
  params: {
    productId: string;
    productTitle: string;
    previousPriceCents: number;
    newPriceCents: number;
    currency: string;
    previousAvailability: string;
    newAvailability: string;
  }
): Promise<number> {
  const isPriceDrop = params.newPriceCents < params.previousPriceCents;
  const isBackInStock =
    params.previousAvailability !== "in_stock" && params.newAvailability === "in_stock";

  if (!isPriceDrop && !isBackInStock) return 0;

  const { data: subs } = await admin
    .from("price_alert_subscriptions")
    .select("*")
    .eq("product_id", params.productId)
    .eq("is_active", true);

  let notified = 0;
  for (const sub of subs ?? []) {
    const hitPrice =
      isPriceDrop &&
      (sub.notify_any_drop ||
        (sub.target_price_cents !== null && params.newPriceCents <= sub.target_price_cents));
    const hitAvail = isBackInStock && sub.notify_availability;

    if (!hitPrice && !hitAvail) continue;

    await dispatchMultiChannelNotification(admin, {
      userId: sub.user_id,
      type: hitPrice ? "price_drop" : "saved_availability",
      title: hitPrice
        ? `Price Drop: ${params.productTitle}`
        : `Back in Stock: ${params.productTitle}`,
      message: hitPrice
        ? `Verified price updated from ${(params.previousPriceCents / 100).toFixed(2)} to ${(params.newPriceCents / 100).toFixed(2)} ${params.currency}.`
        : `${params.productTitle} is now listed as in stock.`,
      dedupeKey: `${hitPrice ? "drop" : "stock"}:${params.productId}:${params.newPriceCents}:${params.newAvailability}`,
    });

    await admin
      .from("price_alert_subscriptions")
      .update({
        last_notified_price_cents: params.newPriceCents,
        last_notified_at: new Date().toISOString(),
      })
      .eq("id", sub.id);

    notified += 1;
  }
  return notified;
}
