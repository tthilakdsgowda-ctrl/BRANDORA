import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { checkPublicRateLimit } from "@/lib/security/trust";
import { awardLoyaltyPoints, expireStaleLoyaltyPoints, redeemLoyaltyPoints } from "@/lib/rewards/loyalty";

export async function GET() {
  const { errorResponse, session } = await requireRole(["customer", "brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  await expireStaleLoyaltyPoints(session.userId);

  const [accountRes, txRes, rulesRes, campaignsRes, rewardsRes] = await Promise.all([
    supabase
      .from("customer_loyalty_accounts")
      .select("*")
      .eq("user_id", session.userId)
      .maybeSingle(),
    supabase
      .from("loyalty_transactions")
      .select("*")
      .eq("user_id", session.userId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("loyalty_rules").select("*").eq("is_active", true).order("rule_key"),
    supabase
      .from("loyalty_campaigns")
      .select("*")
      .eq("is_active", true)
      .order("ends_at", { ascending: true }),
    supabase.from("loyalty_rewards").select("*").eq("is_active", true).order("points_cost"),
  ]);

  return NextResponse.json({
    account: accountRes.data ?? {
      user_id: session.userId,
      points_balance: 0,
      lifetime_earned: 0,
      lifetime_redeemed: 0,
      is_suspended: false,
    },
    transactions: txRes.data ?? [],
    rules: rulesRes.data ?? [],
    campaigns: campaignsRes.data ?? [],
    rewards: rewardsRes.data ?? [],
  });
}

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole(["customer", "brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  if (!checkPublicRateLimit(`rewards:${session.userId}`, 20, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many reward requests. Retry shortly." }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Never trust client-supplied points numbers
  if ("points" in body || "pointsDelta" in body || "balance" in body) {
    return NextResponse.json(
      { error: "Clients cannot modify or specify points balances directly." },
      { status: 403 }
    );
  }

  const action = String(body.action ?? "");

  if (action === "claim_profile_completion") {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, country, interests")
      .eq("id", session.userId)
      .single();

    if (
      !profile?.full_name?.trim() ||
      !profile?.country?.trim() ||
      !Array.isArray(profile?.interests) ||
      profile.interests.length === 0
    ) {
      return NextResponse.json(
        {
          error:
            "Complete your Full Name, Country, and at least 1 Shopping Interest in your profile before claiming Profile Completion points.",
        },
        { status: 400 }
      );
    }

    const result = await awardLoyaltyPoints({
      userId: session.userId,
      ruleKey: "profile_completion",
      idempotencyKey: `profile:${session.userId}`,
      notes: "Completed customer profile fields",
    });

    if (!result.awarded) {
      return NextResponse.json({ error: result.reason }, { status: 409 });
    }
    return NextResponse.json(result, { status: 201 });
  }

  if (action === "submit_survey") {
    const rating = Number(body.rating ?? 0);
    const helpfulFeatures = String(body.helpfulFeatures ?? "").trim();
    const comments = String(body.comments ?? "").trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Rating (1-5) is required." }, { status: 400 });
    }

    const { data: survey, error: sErr } = await supabase
      .from("feedback_surveys")
      .insert({
        user_id: session.userId,
        rating,
        helpful_features: helpfulFeatures.slice(0, 200),
        comments: comments.slice(0, 600),
      })
      .select("*")
      .single();

    if (sErr || !survey) {
      return NextResponse.json({ error: sErr?.message ?? "Survey error." }, { status: 400 });
    }

    const cycleKey = new Date().toISOString().slice(0, 7); // 1 rewarded survey/month max
    const result = await awardLoyaltyPoints({
      userId: session.userId,
      ruleKey: "feedback_survey",
      idempotencyKey: `survey:${session.userId}:${cycleKey}`,
      sourceEntityId: survey.id,
      notes: "Submitted BRANDORA discovery feedback survey",
    });

    return NextResponse.json({ survey, reward: result }, { status: 201 });
  }

  if (action === "participate_campaign") {
    const campaignKey = String(body.campaignKey ?? "").trim();
    if (!campaignKey) {
      return NextResponse.json({ error: "campaignKey is required." }, { status: 400 });
    }

    const { data: campaign } = await supabase
      .from("loyalty_campaigns")
      .select("*")
      .eq("campaign_key", campaignKey)
      .eq("is_active", true)
      .maybeSingle();

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not active or not found." }, { status: 404 });
    }

    const now = Date.now();
    if (
      new Date(campaign.starts_at).getTime() > now ||
      new Date(campaign.ends_at).getTime() < now
    ) {
      return NextResponse.json({ error: "Campaign is outside active window." }, { status: 409 });
    }

    const result = await awardLoyaltyPoints({
      userId: session.userId,
      ruleKey: "eligible_campaign",
      idempotencyKey: `campaign:${session.userId}:${campaign.campaign_key}`,
      sourceEntityId: campaign.id,
      overridePoints: campaign.points_reward,
      notes: `Campaign participation: ${campaign.title}`,
    });

    if (!result.awarded) {
      return NextResponse.json({ error: result.reason }, { status: 409 });
    }
    return NextResponse.json(result, { status: 201 });
  }

  if (action === "redeem") {
    const rewardKey = String(body.rewardKey ?? "").trim();
    if (!rewardKey) {
      return NextResponse.json({ error: "rewardKey is required." }, { status: 400 });
    }

    const res = await redeemLoyaltyPoints({ userId: session.userId, rewardKey });
    if (!res.redeemed) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json(res, { status: 201 });
  }

  return NextResponse.json({ error: "Unsupported rewards action." }, { status: 400 });
}
