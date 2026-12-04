import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { validateSafeExternalUrl, checkPublicRateLimit } from "@/lib/security/trust";
import { isValidUsername } from "@/lib/community/core";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { session } = await getSessionContext();

  if (!supabase) {
    return NextResponse.json({
      creators: [],
      myApplication: null,
      myAnalytics: null,
      affiliateLinksCount: 0,
    });
  }

  const { data: creators } = await supabase
    .from("community_profiles")
    .select("*")
    .eq("is_creator", true)
    .eq("is_public", true)
    .eq("is_suspended", false)
    .order("followers_count", { ascending: false })
    .limit(30);

  let myApplication = null;
  let myAnalytics = null;
  let affiliateLinksCount = 0;

  if (session) {
    const [appRes, postsRes, colsRes, affRes] = await Promise.all([
      supabase
        .from("creator_applications")
        .select("*")
        .eq("user_id", session.userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("community_posts")
        .select("likes_count, comments_count, saves_count, shares_count")
        .eq("author_id", session.userId)
        .eq("moderation_status", "published"),
      supabase
        .from("collections")
        .select("id")
        .eq("user_id", session.userId)
        .eq("is_public", true),
      supabase
        .from("affiliate_networks")
        .select("id", { count: "exact", head: true })
        .eq("partnership_status", "approved")
        .eq("is_active", true),
    ]);

    myApplication = appRes.data ?? null;
    affiliateLinksCount = affRes.count ?? 0;

    const myPosts = postsRes.data ?? [];
    myAnalytics = {
      publishedPosts: myPosts.length,
      publicCollections: (colsRes.data ?? []).length,
      totalLikes: myPosts.reduce((s, p) => s + (p.likes_count ?? 0), 0),
      totalComments: myPosts.reduce((s, p) => s + (p.comments_count ?? 0), 0),
      totalSaves: myPosts.reduce((s, p) => s + (p.saves_count ?? 0), 0),
      totalShares: myPosts.reduce((s, p) => s + (p.shares_count ?? 0), 0),
    };
  }

  return NextResponse.json({
    creators: creators ?? [],
    myApplication,
    myAnalytics,
    affiliateLinksCount,
  });
}

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  if (!checkPublicRateLimit(`creator-app:${session.userId}`, 3, 24 * 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Creator application limit reached for today." },
      { status: 429 }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const displayName = String(body.displayName ?? "").trim();
  const handle = String(body.handle ?? "").trim().toLowerCase();
  const niche = String(body.niche ?? "Fashion & Lifestyle").trim();
  const portfolioUrl = String(body.portfolioUrl ?? "").trim();
  const pitch = String(body.pitch ?? "").trim();

  if (displayName.length < 2 || !isValidUsername(handle) || pitch.length < 20) {
    return NextResponse.json(
      { error: "displayName, valid handle (3-30 lowercase chars), and pitch (20+ chars) required." },
      { status: 400 }
    );
  }
  const urlCheck = validateSafeExternalUrl(portfolioUrl);
  if (!urlCheck.safe || !portfolioUrl.startsWith("https://")) {
    return NextResponse.json(
      { error: "Valid HTTPS portfolio or social URL is required." },
      { status: 400 }
    );
  }

  const { data: app, error } = await supabase
    .from("creator_applications")
    .insert({
      user_id: session.userId,
      display_name: displayName,
      handle,
      niche,
      portfolio_url: portfolioUrl,
      pitch,
      status: "submitted",
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ application: app }, { status: 201 });
}
