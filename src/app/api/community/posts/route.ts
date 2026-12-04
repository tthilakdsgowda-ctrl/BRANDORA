import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { checkPublicRateLimit, validateSafeExternalUrl } from "@/lib/security/trust";

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  if (!checkPublicRateLimit(`comm-post:${session.userId}`, 10, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Post rate limit exceeded. Wait briefly before sharing again." },
      { status: 429 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return supabaseNotConfiguredResponse();

  // Verify author has a non-suspended community profile
  const { data: prof } = await supabase
    .from("community_profiles")
    .select("user_id, is_suspended, posts_count")
    .eq("user_id", session.userId)
    .maybeSingle();

  if (!prof) {
    return NextResponse.json(
      { error: "Create your Community Profile before publishing posts." },
      { status: 400 }
    );
  }
  if (prof.is_suspended) {
    return NextResponse.json({ error: "Community posting is suspended on this account." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  const description = String(body.description ?? "").trim();
  const postType = String(body.postType ?? "product_discovery");
  const category = String(body.category ?? "Lifestyle").trim();
  const disclosureType = String(body.disclosureType ?? "organic");
  const disclosureNote = String(body.disclosureNote ?? "").trim();
  const externalUrl = body.externalUrl ? String(body.externalUrl).trim() : null;

  if (title.length < 3 || description.length < 10) {
    return NextResponse.json(
      { error: "Title (3+ chars) and description (10+ chars) are required." },
      { status: 400 }
    );
  }

  if (externalUrl) {
    const check = validateSafeExternalUrl(externalUrl);
    if (!check.safe) {
      return NextResponse.json({ error: check.reason ?? "Invalid external link." }, { status: 400 });
    }
  }

  const { data: post, error } = await supabase
    .from("community_posts")
    .insert({
      author_id: session.userId,
      post_type: postType,
      title,
      description,
      brand_id: typeof body.brandId === "string" && body.brandId ? body.brandId : null,
      product_id: typeof body.productId === "string" && body.productId ? body.productId : null,
      category,
      external_url: externalUrl,
      disclosure_type: disclosureType,
      disclosure_note: disclosureNote,
      moderation_status: "published",
    })
    .select("*")
    .single();

  if (error || !post) {
    return NextResponse.json({ error: error?.message ?? "Unable to create post." }, { status: 400 });
  }

  if (typeof body.imageUrl === "string" && validateSafeExternalUrl(body.imageUrl).safe) {
    await supabase.from("community_post_images").insert({
      post_id: post.id,
      image_url: body.imageUrl.trim(),
      alt_text: title,
    });
  }

  await admin
    .from("community_profiles")
    .update({ posts_count: (prof.posts_count ?? 0) + 1 })
    .eq("user_id", session.userId);

  return NextResponse.json({ post }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  if (!checkPublicRateLimit(`comm-eng:${session.userId}`, 60, 60 * 1000)) {
    return NextResponse.json({ error: "Engagement rate limit exceeded." }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const postId = String(body.postId ?? "");
  const action = String(body.action ?? "");
  if (!postId) return NextResponse.json({ error: "postId required." }, { status: 400 });

  const { data: post } = await admin
    .from("community_posts")
    .select("id, author_id, likes_count, comments_count, saves_count, shares_count, moderation_status")
    .eq("id", postId)
    .single();

  if (!post) return NextResponse.json({ error: "Post not found." }, { status: 404 });

  if (action === "like") {
    const { error } = await supabase
      .from("community_post_likes")
      .insert({ post_id: postId, user_id: session.userId });
    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "Already liked this post." }, { status: 409 });
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const { count } = await admin
      .from("community_post_likes")
      .select("id", { count: "exact", head: true })
      .eq("post_id", postId);
    await admin.from("community_posts").update({ likes_count: count ?? 0 }).eq("id", postId);
    return NextResponse.json({ likesCount: count ?? 0 });
  }

  if (action === "unlike") {
    await supabase
      .from("community_post_likes")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", session.userId);
    const { count } = await admin
      .from("community_post_likes")
      .select("id", { count: "exact", head: true })
      .eq("post_id", postId);
    await admin.from("community_posts").update({ likes_count: count ?? 0 }).eq("id", postId);
    return NextResponse.json({ likesCount: count ?? 0 });
  }

  if (action === "save") {
    const { error } = await supabase
      .from("community_post_saves")
      .insert({ post_id: postId, user_id: session.userId });
    if (error && error.code !== "23505") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const { count } = await admin
      .from("community_post_saves")
      .select("id", { count: "exact", head: true })
      .eq("post_id", postId);
    await admin.from("community_posts").update({ saves_count: count ?? 0 }).eq("id", postId);
    return NextResponse.json({ savesCount: count ?? 0 });
  }

  if (action === "share") {
    const nextShares = (post.shares_count ?? 0) + 1;
    await admin.from("community_posts").update({ shares_count: nextShares }).eq("id", postId);
    return NextResponse.json({ sharesCount: nextShares });
  }

  if (action === "comment") {
    const text = String(body.body ?? "").trim();
    const parentCommentId = body.parentCommentId ? String(body.parentCommentId) : null;
    if (!text || text.length > 1000) {
      return NextResponse.json({ error: "Comment must be 1–1000 characters." }, { status: 400 });
    }
    const { data: comment, error } = await supabase
      .from("community_post_comments")
      .insert({
        post_id: postId,
        user_id: session.userId,
        parent_comment_id: parentCommentId,
        body: text,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const { count } = await admin
      .from("community_post_comments")
      .select("id", { count: "exact", head: true })
      .eq("post_id", postId)
      .eq("moderation_status", "visible");
    await admin.from("community_posts").update({ comments_count: count ?? 0 }).eq("id", postId);

    return NextResponse.json({ comment }, { status: 201 });
  }

  if (action === "appeal" && post.author_id === session.userId) {
    const appealText = String(body.appealText ?? "").trim();
    if (appealText.length < 10) {
      return NextResponse.json({ error: "Provide at least 10 characters for appeal." }, { status: 400 });
    }
    await supabase
      .from("community_posts")
      .update({ moderation_status: "appealed" })
      .eq("id", postId);
    await admin.from("community_moderation_actions").insert({
      target_type: "post",
      target_id: postId,
      action: "remove_post",
      reason: "Author appeal submitted",
      appeal_text: appealText,
      appeal_status: "submitted",
    });
    return NextResponse.json({ appealed: true });
  }

  return NextResponse.json({ error: "Unsupported post engagement action." }, { status: 400 });
}
