import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("audit.read");
  if (errorResponse || !supabase) return errorResponse!;

  const [
    membersRes,
    creatorsRes,
    postsRes,
    reportsRes,
    collectionsRes,
    appsRes,
    modRes,
    engagementPostsRes,
  ] = await Promise.all([
    supabase.from("community_profiles").select("user_id", { count: "exact", head: true }),
    supabase
      .from("community_profiles")
      .select("user_id", { count: "exact", head: true })
      .eq("is_creator", true)
      .eq("is_suspended", false),
    supabase
      .from("community_posts")
      .select("id", { count: "exact", head: true })
      .eq("moderation_status", "published"),
    supabase
      .from("community_reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("collections")
      .select("id", { count: "exact", head: true })
      .eq("is_public", true),
    supabase
      .from("creator_applications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("community_moderation_actions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("community_posts")
      .select("likes_count, comments_count, saves_count, shares_count")
      .limit(1000),
  ]);

  const rows = engagementPostsRes.data ?? [];
  const totalLikes = rows.reduce((s, p) => s + (p.likes_count ?? 0), 0);
  const totalComments = rows.reduce((s, p) => s + (p.comments_count ?? 0), 0);
  const totalSaves = rows.reduce((s, p) => s + (p.saves_count ?? 0), 0);

  return NextResponse.json({
    kpis: {
      totalCommunityMembers: membersRes.count ?? 0,
      activeCreators: creatorsRes.count ?? 0,
      publishedPosts: postsRes.count ?? 0,
      reportedContent: (reportsRes.data ?? []).filter((r) => r.status === "open").length,
      popularCollections: collectionsRes.count ?? 0,
      totalEngagements: totalLikes + totalComments + totalSaves,
      moderationActions: (modRes.data ?? []).length,
    },
    reports: reportsRes.data ?? [],
    creatorApplications: appsRes.data ?? [],
    moderationHistory: modRes.data ?? [],
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission("brands.moderate");
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const target = String(body.target ?? "");
  const id = String(body.id ?? "");
  const reason = String(body.reason ?? "").trim();

  if (!id) return NextResponse.json({ error: "id is required." }, { status: 400 });

  if (target === "creator_application") {
    const status = String(body.status ?? "");
    if (!["approved", "rejected", "under_review"].includes(status)) {
      return NextResponse.json({ error: "Valid creator decision required." }, { status: 400 });
    }
    const { data: app, error } = await supabase
      .from("creator_applications")
      .update({
        status,
        admin_notes: reason || null,
        reviewed_by: session.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !app) return NextResponse.json({ error: error?.message ?? "Not found" }, { status: 400 });

    if (status === "approved") {
      await supabase.from("community_profiles").upsert(
        {
          user_id: app.user_id,
          username: app.handle,
          display_name: app.display_name,
          is_creator: true,
          is_public: true,
        },
        { onConflict: "user_id" }
      );
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `creator_application.${status}`,
      entityType: "creator_application",
      entityId: id,
      reason: reason || undefined,
    });
    return NextResponse.json({ application: app });
  }

  if (target === "moderate_post") {
    const action = String(body.action ?? "remove_post");
    const nextModStatus =
      action === "restore_post" || action === "approve_appeal" ? "published" : "removed";

    const { error } = await supabase
      .from("community_posts")
      .update({ moderation_status: nextModStatus })
      .eq("id", id);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await supabase.from("community_moderation_actions").insert({
      target_type: "post",
      target_id: id,
      action,
      moderator_id: session.userId,
      reason: reason || "Moderated by administrator",
      appeal_status:
        action === "approve_appeal"
          ? "approved"
          : action === "reject_appeal"
            ? "rejected"
            : "none",
    });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `community_post.${action}`,
      entityType: "community_post",
      entityId: id,
      reason: reason || undefined,
    });
    return NextResponse.json({ updated: true, moderationStatus: nextModStatus });
  }

  if (target === "moderate_comment") {
    await supabase
      .from("community_post_comments")
      .update({ moderation_status: "hidden" })
      .eq("id", id);

    await supabase.from("community_moderation_actions").insert({
      target_type: "comment",
      target_id: id,
      action: "hide_comment",
      moderator_id: session.userId,
      reason: reason || "Inappropriate comment hidden",
    });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "community_comment.hide",
      entityType: "community_post_comment",
      entityId: id,
      reason: reason || undefined,
    });
    return NextResponse.json({ hidden: true });
  }

  if (target === "suspend_user") {
    const suspend = Boolean(body.suspend ?? true);
    await supabase
      .from("community_profiles")
      .update({ is_suspended: suspend })
      .eq("user_id", id);

    await supabase.from("community_moderation_actions").insert({
      target_type: "user",
      target_id: id,
      action: "suspend_user",
      moderator_id: session.userId,
      reason: reason || "Community abuse review",
    });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: suspend ? "community_user.suspend" : "community_user.restore",
      entityType: "community_profile",
      entityId: id,
      reason: reason || undefined,
    });
    return NextResponse.json({ suspended: suspend });
  }

  if (target === "report") {
    const status = String(body.status ?? "resolved");
    const { data: rep, error } = await supabase
      .from("community_reports")
      .update({ status })
      .eq("id", id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await supabase.from("community_moderation_actions").insert({
      target_type: rep.target_type,
      target_id: rep.target_id,
      action: "dismiss_report",
      moderator_id: session.userId,
      reason: reason || `Report marked ${status}`,
    });
    return NextResponse.json({ report: rep });
  }

  return NextResponse.json({ error: "Unsupported community admin target." }, { status: 400 });
}
