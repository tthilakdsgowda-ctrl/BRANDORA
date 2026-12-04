import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { BRANDS, PRODUCTS } from "@/data/catalog";
import { BUILTIN_EDITORIAL_GUIDES } from "@/lib/seo/config";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category")?.trim() || "";
  const postType = searchParams.get("postType")?.trim() || "";

  const supabase = await createSupabaseServerClient();
  const { session } = await getSessionContext();

  if (!supabase) {
    return NextResponse.json({
      source: "unconfigured",
      posts: [],
      creators: [],
      popularCollections: [],
      trendingBrands: BRANDS.filter((b) => b.isTrending).slice(0, 4),
      popularProducts: PRODUCTS.filter((p) => p.isFeatured).slice(0, 4),
      recentGuides: BUILTIN_EDITORIAL_GUIDES.slice(0, 3),
    });
  }

  let blockedIds: string[] = [];
  if (session) {
    const { data: blocks } = await supabase
      .from("user_blocks")
      .select("blocked_id")
      .eq("blocker_id", session.userId);
    blockedIds = (blocks ?? []).map((b) => b.blocked_id);
  }

  let postsQ = supabase
    .from("community_posts")
    .select(
      "*, author:community_profiles!author_id(username, display_name, avatar_url, is_creator), brand:brands(slug, name), product:products(slug, title, price_cents, currency), images:community_post_images(*), comments:community_post_comments(id, user_id, parent_comment_id, body, moderation_status, created_at)"
    )
    .eq("moderation_status", "published")
    .order("created_at", { ascending: false })
    .limit(40);

  if (category) postsQ = postsQ.eq("category", category);
  if (postType) postsQ = postsQ.eq("post_type", postType);

  const [postsRes, creatorsRes, collectionsRes, brandsRes, productsRes, guidesRes] =
    await Promise.all([
      postsQ,
      supabase
        .from("community_profiles")
        .select("*")
        .eq("is_creator", true)
        .eq("is_public", true)
        .eq("is_suspended", false)
        .order("followers_count", { ascending: false })
        .limit(8),
      supabase
        .from("collections")
        .select("id, name, description, share_slug, created_at")
        .eq("is_public", true)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("brands")
        .select("id, slug, name, country, is_verified, is_trending")
        .eq("approval_status", "approved")
        .order("is_trending", { ascending: false })
        .limit(6),
      supabase
        .from("products")
        .select("id, slug, title, price_cents, currency, availability")
        .eq("listing_status", "published")
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("platform_content")
        .select("id, title, subtitle, content_type, created_at")
        .in("content_type", ["article", "editorial", "collection"])
        .order("created_at", { ascending: false })
        .limit(4),
    ]);

  const blockedSet = new Set(blockedIds);
  const visiblePosts = (postsRes.data ?? [])
    .filter((p) => !blockedSet.has(p.author_id))
    .map((p) => ({
      ...p,
      comments: Array.isArray(p.comments)
        ? p.comments.filter((c: { moderation_status?: string }) => c.moderation_status === "visible")
        : [],
    }));

  return NextResponse.json({
    source: "database",
    posts: visiblePosts,
    creators: creatorsRes.data ?? [],
    popularCollections: collectionsRes.data ?? [],
    trendingBrands:
      brandsRes.data && brandsRes.data.length > 0
        ? brandsRes.data
        : BRANDS.filter((b) => b.isTrending).slice(0, 4),
    popularProducts:
      productsRes.data && productsRes.data.length > 0
        ? productsRes.data
        : PRODUCTS.filter((p) => p.isFeatured).slice(0, 4),
    recentGuides:
      guidesRes.data && guidesRes.data.length > 0
        ? guidesRes.data
        : BUILTIN_EDITORIAL_GUIDES.slice(0, 3),
  });
}
