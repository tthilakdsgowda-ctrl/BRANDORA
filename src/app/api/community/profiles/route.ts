import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { dispatchMultiChannelNotification } from "@/lib/rewards/loyalty";
import { isValidUsername } from "@/lib/community/core";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const username = searchParams.get("username")?.trim().toLowerCase();
  const mine = searchParams.get("mine") === "1";

  const supabase = await createSupabaseServerClient();
  const { session } = await getSessionContext();
  if (!supabase) return supabaseNotConfiguredResponse();

  if (mine) {
    if (!session) return NextResponse.json({ profile: null });
    const { data } = await supabase
      .from("community_profiles")
      .select("*")
      .eq("user_id", session.userId)
      .maybeSingle();
    return NextResponse.json({ profile: data ?? null });
  }

  if (!username) {
    const { data: suggested } = await supabase
      .from("community_profiles")
      .select("user_id, username, display_name, bio, country, is_creator, followers_count")
      .eq("is_public", true)
      .eq("is_suspended", false)
      .order("followers_count", { ascending: false })
      .limit(12);
    return NextResponse.json({ profiles: suggested ?? [] });
  }

  const admin = createSupabaseAdminClient();
  const client = admin ?? supabase;

  const { data: profile } = await client
    .from("community_profiles")
    .select("*")
    .eq("username", username)
    .maybeSingle();

  if (!profile) {
    return NextResponse.json({ error: "Community profile not found." }, { status: 404 });
  }

  const isOwner = session?.userId === profile.user_id;
  if ((!profile.is_public || profile.is_suspended) && !isOwner && session?.role !== "admin") {
    return NextResponse.json(
      { error: "This profile is private.", isPrivate: true },
      { status: 403 }
    );
  }

  const [{ data: posts }, { data: publicCols }] = await Promise.all([
    supabase
      .from("community_posts")
      .select("*, brand:brands(slug, name), product:products(slug, title)")
      .eq("author_id", profile.user_id)
      .eq("moderation_status", "published")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("collections")
      .select("id, name, description, share_slug, created_at")
      .eq("user_id", profile.user_id)
      .eq("is_public", true),
  ]);

  let isFollowing = false;
  if (session && !isOwner) {
    const { data: fol } = await supabase
      .from("user_follows")
      .select("id")
      .eq("follower_id", session.userId)
      .eq("following_id", profile.user_id)
      .maybeSingle();
    isFollowing = Boolean(fol);
  }

  return NextResponse.json({
    profile,
    posts: posts ?? [],
    publicCollections: publicCols ?? [],
    isFollowing,
  });
}

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const username = String(body.username ?? "").trim().toLowerCase();
  const displayName = String(body.displayName ?? "").trim();
  if (!isValidUsername(username) || displayName.length < 2) {
    return NextResponse.json(
      { error: "Username (3-30 lowercase alphanumeric/_) and display name required." },
      { status: 400 }
    );
  }

  const { data: saved, error } = await supabase
    .from("community_profiles")
    .upsert(
      {
        user_id: session.userId,
        username,
        display_name: displayName,
        bio: String(body.bio ?? "").trim().slice(0, 400),
        country: String(body.country ?? "").trim(),
        favourite_categories: Array.isArray(body.favouriteCategories)
          ? body.favouriteCategories.map(String)
          : [],
        is_public: body.isPublic !== false,
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ profile: saved }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action = String(body.action ?? "");
  const targetUserId = String(body.targetUserId ?? "");
  if (!targetUserId || targetUserId === session.userId) {
    return NextResponse.json({ error: "Valid other targetUserId required." }, { status: 400 });
  }

  if (action === "follow") {
    const { error } = await supabase
      .from("user_follows")
      .insert({ follower_id: session.userId, following_id: targetUserId });
    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "Already following this member." }, { status: 409 });
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const [{ count: targetFols }, { count: myFollowing }] = await Promise.all([
      admin.from("user_follows").select("id", { count: "exact", head: true }).eq("following_id", targetUserId),
      admin.from("user_follows").select("id", { count: "exact", head: true }).eq("follower_id", session.userId),
    ]);
    await Promise.all([
      admin.from("community_profiles").update({ followers_count: targetFols ?? 0 }).eq("user_id", targetUserId),
      admin.from("community_profiles").update({ following_count: myFollowing ?? 0 }).eq("user_id", session.userId),
    ]);

    await dispatchMultiChannelNotification(admin, {
      userId: targetUserId,
      type: "community_follow",
      title: "New BRANDORA Community Follower",
      message: "Another community member started following your discovery feed.",
      dedupeKey: `cfollow:${session.userId}:${targetUserId}`,
    });

    return NextResponse.json({ following: true });
  }

  if (action === "unfollow") {
    await supabase
      .from("user_follows")
      .delete()
      .eq("follower_id", session.userId)
      .eq("following_id", targetUserId);
    return NextResponse.json({ following: false });
  }

  if (action === "block") {
    await supabase
      .from("user_blocks")
      .upsert(
        { blocker_id: session.userId, blocked_id: targetUserId },
        { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true }
      );
    return NextResponse.json({ blocked: true });
  }

  if (action === "unblock") {
    await supabase
      .from("user_blocks")
      .delete()
      .eq("blocker_id", session.userId)
      .eq("blocked_id", targetUserId);
    return NextResponse.json({ blocked: false });
  }

  if (action === "report") {
    const reason = String(body.reason ?? "abuse");
    const details = String(body.details ?? "").trim();
    const { data: rep, error } = await supabase
      .from("community_reports")
      .insert({
        reporter_id: session.userId,
        target_type: String(body.targetType ?? "user"),
        target_id: String(body.targetId ?? targetUserId),
        reason,
        details,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ report: rep }, { status: 201 });
  }

  return NextResponse.json({ error: "Unsupported profile action." }, { status: 400 });
}
