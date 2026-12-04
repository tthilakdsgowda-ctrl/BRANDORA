"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  ExternalLink,
  Flag,
  Heart,
  MessageCircle,
  PlusCircle,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { CATEGORIES } from "@/data/catalog";
import { COMMUNITY_POST_TYPES, DISCLOSURE_BADGES } from "@/lib/community/core";
import { Button } from "@/components/ui/Button";
import { SponsoredAdSlot } from "@/components/SponsoredAdSlot";

interface CommunityPostRow {
  id: string;
  author_id: string;
  post_type: string;
  title: string;
  description: string;
  category: string;
  external_url: string | null;
  disclosure_type: "organic" | "sponsored" | "affiliate" | "paid_partnership";
  disclosure_note: string;
  likes_count: number;
  comments_count: number;
  saves_count: number;
  shares_count: number;
  created_at: string;
  author?: { username?: string; display_name?: string; is_creator?: boolean } | null;
  brand?: { slug?: string; name?: string } | null;
  product?: { slug?: string; title?: string } | null;
  images?: Array<{ id: string; image_url: string; alt_text: string }>;
  comments?: Array<{
    id: string;
    user_id: string;
    parent_comment_id: string | null;
    body: string;
    created_at: string;
  }>;
}

export default function CommunityHomepage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [posts, setPosts] = useState<CommunityPostRow[]>([]);
  const [creators, setCreators] = useState<Array<Record<string, unknown>>>([]);
  const [collections, setCollections] = useState<Array<Record<string, unknown>>>([]);
  const [trendingBrands, setTrendingBrands] = useState<Array<Record<string, unknown>>>([]);
  const [popularProducts, setPopularProducts] = useState<Array<Record<string, unknown>>>([]);
  const [recentGuides, setRecentGuides] = useState<Array<Record<string, unknown>>>([]);
  const [myProfile, setMyProfile] = useState<{ username: string } | null>(null);

  const [filterCat, setFilterCat] = useState("");
  const [filterType, setFilterType] = useState("");
  const [showComposer, setShowComposer] = useState(false);

  // Composer Fields
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [postType, setPostType] = useState<string>(COMMUNITY_POST_TYPES[0].value);
  const [category, setCategory] = useState<string>(CATEGORIES[0].id);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [disclosureType, setDisclosureType] = useState<
    "organic" | "sponsored" | "affiliate" | "paid_partnership"
  >("organic");
  const [disclosureNote, setDisclosureNote] = useState("");

  // Comment draft per post
  const [commentText, setCommentText] = useState<Record<string, string>>({});

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterCat) qs.set("category", filterCat);
      if (filterType) qs.set("postType", filterType);

      const [feedRes, profRes] = await Promise.all([
        fetch(`/api/community/feed?${qs.toString()}`, { cache: "no-store" }),
        user ? fetch("/api/community/profiles?mine=1", { cache: "no-store" }) : Promise.resolve(null),
      ]);

      if (feedRes.ok) {
        const f = await feedRes.json();
        setPosts(f.posts ?? []);
        setCreators(f.creators ?? []);
        setCollections(f.popularCollections ?? []);
        setTrendingBrands(f.trendingBrands ?? []);
        setPopularProducts(f.popularProducts ?? []);
        setRecentGuides(f.recentGuides ?? []);
      }
      if (profRes && profRes.ok) {
        const p = await profRes.json();
        setMyProfile(p.profile ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [filterCat, filterType, user]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/community/profiles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, displayName, isPublic: true }),
    });
    const d = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: d.error ?? "Unable to save community profile." });
      return;
    }
    setNotice({ type: "ok", text: `Community profile @${d.profile.username} activated.` });
    await loadFeed();
  }

  async function handleImageUpload(file: File | null) {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/community/upload", { method: "POST", body: fd });
    const d = await res.json();
    if (res.ok) setImageUrl(d.url);
    else setNotice({ type: "err", text: d.error ?? "Upload failed." });
  }

  async function submitPost(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/community/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        postType,
        category,
        title,
        description,
        externalUrl: externalUrl || undefined,
        imageUrl: imageUrl || undefined,
        disclosureType,
        disclosureNote,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: d.error ?? "Failed to publish post." });
      return;
    }
    setTitle("");
    setDescription("");
    setExternalUrl("");
    setImageUrl("");
    setShowComposer(false);
    setNotice({ type: "ok", text: "Post published to BRANDORA Community!" });
    await loadFeed();
  }

  async function engage(postId: string, action: string, extra?: Record<string, unknown>) {
    const res = await fetch("/api/community/posts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postId, action, ...extra }),
    });
    const d = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: d.error ?? "Sign in to interact." });
      return;
    }
    if (action === "comment") {
      setCommentText((prev) => ({ ...prev, [postId]: "" }));
    }
    await loadFeed();
  }

  async function followCollection(collectionId: string) {
    const res = await fetch("/api/community/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ collectionId, action: "follow" }),
    });
    if (res.ok) {
      setNotice({ type: "ok", text: "Following public collection!" });
    }
  }

  async function reportPost(post: CommunityPostRow) {
    const res = await fetch("/api/community/profiles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "report",
        targetType: "post",
        targetId: post.id,
        targetUserId: post.author_id,
        reason: "spam",
        details: `Reported community post: ${post.title}`,
      }),
    });
    if (res.ok) {
      setNotice({ type: "ok", text: "Report sent to BRANDORA Community Moderation." });
    } else {
      setNotice({ type: "err", text: "Sign in to report posts." });
    }
  }

  return (
    <div className="bg-[#FFFFFF]">
      {/* Hero */}
      <section className="border-b border-[#E5E7EB] bg-[#F5F7FA] py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#0F172A]">
                <Users className="h-3.5 w-3.5 text-[#C9A227]" />
                BRANDORA Community &amp; Social Discovery
              </span>
              <h1 className="mt-3 font-heading text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
                Curated Brand Recommendations &amp; Member Discoveries
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#6B7280] sm:text-base">
                Follow trusted shoppers and creators, explore public brand wishlists, and share
                verified product finds with clear sponsorship and affiliate disclosures.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/community/creators"
                className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:border-[#0F172A]"
              >
                BRANDORA Creators
              </Link>
              {myProfile && (
                <Link
                  href={`/community/${myProfile.username}`}
                  className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:border-[#0F172A]"
                >
                  @{myProfile.username}
                </Link>
              )}
              <Button
                size="sm"
                variant="primary"
                onClick={() => setShowComposer((v) => !v)}
              >
                <PlusCircle className="mr-1.5 h-4 w-4" />
                Share Discovery
              </Button>
            </div>
          </div>

          {/* Filter Strip */}
          <div className="mt-6 flex flex-wrap gap-2 text-xs">
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
            >
              <option value="">All Discovery Types</option>
              {COMMUNITY_POST_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {notice && (
          <div
            className={`mb-6 rounded-xl border px-4 py-3 text-xs font-medium ${
              notice.type === "err"
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Composer or Community Profile Setup */}
        {showComposer && (
          <div className="mb-8 rounded-2xl border border-[#0F172A] bg-[#F5F7FA] p-6 text-xs">
            {!user ? (
              <p>
                Please <Link href="/auth" className="font-semibold text-[#315CF5] underline">sign in</Link> to publish community recommendations.
              </p>
            ) : !myProfile ? (
              <form onSubmit={saveProfile} className="space-y-3">
                <h2 className="font-heading text-base font-bold">Create Your Public Community Profile First</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username (lowercase letters/numbers/_)" className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2" />
                  <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Display Name" className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2" />
                </div>
                <Button type="submit" size="sm" variant="primary">Create Profile</Button>
              </form>
            ) : (
              <form onSubmit={submitPost} className="space-y-3">
                <h2 className="font-heading text-base font-bold">Publish a Community Discovery</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <select value={postType} onChange={(e) => setPostType(e.target.value)} className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2">
                    {COMMUNITY_POST_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2">
                    {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select value={disclosureType} onChange={(e) => setDisclosureType(e.target.value as typeof disclosureType)} className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2">
                    <option value="organic">Organic Recommendation</option>
                    <option value="affiliate">Affiliate Link Included</option>
                    <option value="sponsored">Sponsored Post</option>
                    <option value="paid_partnership">Paid Brand Partnership</option>
                  </select>
                </div>
                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Discovery Headline *" className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2" />
                <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Why recommend this brand or product? Share real attributes and impressions *" className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2" />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input type="url" value={externalUrl} onChange={(e) => setExternalUrl(e.target.value)} placeholder="Optional verified HTTPS reference URL" className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2" />
                  <input value={disclosureNote} onChange={(e) => setDisclosureNote(e.target.value)} placeholder="Disclosure note (if sponsored/affiliate)" className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void handleImageUpload(e.target.files?.[0] ?? null)} />
                  <Button type="submit" size="sm" variant="primary">Publish Post</Button>
                </div>
              </form>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Main Visual Feed */}
          <div className="space-y-6 lg:col-span-8">
            <SponsoredAdSlot placement="community" />
            <h2 className="font-heading text-xl font-bold text-[#0F172A]">
              Community Discoveries ({posts.length})
            </h2>

            {loading ? (
              <p className="text-sm text-[#6B7280]">Loading discovery feed...</p>
            ) : posts.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-8 text-center text-sm text-[#6B7280]">
                No community posts published yet matching your filter. Be the first member to share a discovery!
              </div>
            ) : (
              posts.map((post) => {
                const badge = DISCLOSURE_BADGES[post.disclosure_type] ?? DISCLOSURE_BADGES.organic;
                return (
                  <article key={post.id} className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        {post.author?.username ? (
                          <Link href={`/community/${post.author.username}`} className="font-semibold text-[#0F172A] hover:underline">
                            @{post.author.username}
                          </Link>
                        ) : (
                          <span className="font-semibold">Member</span>
                        )}
                        {post.author?.is_creator && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF6EE] px-2 py-0.5 text-[10px] font-semibold text-[#9E7935]">
                            <Sparkles className="h-3 w-3" />
                            Creator
                          </span>
                        )}
                        <span className="text-[#6B7280]">· {post.category}</span>
                      </div>

                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${badge.style}`}>
                        {badge.label}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-heading text-lg font-bold text-[#0F172A]">{post.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#374151]">{post.description}</p>
                      {post.disclosure_note && (
                        <p className="mt-1.5 text-[11px] italic text-[#6B7280]">
                          Disclosure: {post.disclosure_note}
                        </p>
                      )}
                    </div>

                    {post.images && post.images.length > 0 && (
                      <div className="overflow-hidden rounded-xl border border-[#E5E7EB]">
                        <img
                          src={post.images[0].image_url}
                          alt={post.images[0].alt_text || post.title}
                          className="max-h-80 w-full object-cover"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      {post.brand?.slug && (
                        <Link href={`/brands/${post.brand.slug}`} className="rounded-lg bg-[#F5F7FA] px-2.5 py-1 font-medium text-[#315CF5]">
                          Brand: {post.brand.name}
                        </Link>
                      )}
                      {post.product?.slug && (
                        <Link href={`/products/${post.product.slug}`} className="rounded-lg bg-[#F5F7FA] px-2.5 py-1 font-medium text-[#315CF5]">
                          Product: {post.product.title}
                        </Link>
                      )}
                      {post.external_url && (
                        <a href={post.external_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#315CF5] underline">
                          External Link <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {/* Engagement Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#6B7280]">
                      <div className="flex flex-wrap gap-3">
                        <button type="button" onClick={() => void engage(post.id, "like")} className="inline-flex items-center gap-1 hover:text-rose-600">
                          <Heart className="h-4 w-4" /> {post.likes_count}
                        </button>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="h-4 w-4" /> {post.comments_count}
                        </span>
                        <button type="button" onClick={() => void engage(post.id, "save")} className="inline-flex items-center gap-1 hover:text-[#315CF5]">
                          <Bookmark className="h-4 w-4" /> {post.saves_count}
                        </button>
                        <button type="button" onClick={() => void engage(post.id, "share")} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                          <Share2 className="h-4 w-4" /> {post.shares_count}
                        </button>
                      </div>
                      <button type="button" onClick={() => void reportPost(post)} className="inline-flex items-center gap-1 hover:text-rose-700">
                        <Flag className="h-3.5 w-3.5" /> Report
                      </button>
                    </div>

                    {/* Comments & Reply input */}
                    <div className="space-y-2 border-t border-[#ECEEF2] pt-3 text-xs">
                      {(post.comments ?? []).slice(0, 4).map((c) => (
                        <div key={c.id} className="rounded-lg bg-[#F5F7FA] px-3 py-2">
                          <p className="text-[#111111]">{c.body}</p>
                        </div>
                      ))}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void engage(post.id, "comment", { body: commentText[post.id] ?? "" });
                        }}
                        className="flex gap-2"
                      >
                        <input
                          value={commentText[post.id] ?? ""}
                          onChange={(e) =>
                            setCommentText((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder="Add a helpful comment..."
                          className="flex-1 rounded-lg border border-[#E5E7EB] px-3 py-1.5"
                        />
                        <Button type="submit" size="sm" variant="outline">Post</Button>
                      </form>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Sidebar: Popular Collections, Creators, Trending Brands, Guides */}
          <aside className="space-y-6 lg:col-span-4 text-xs">
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-5 space-y-3">
              <h3 className="font-heading text-sm font-bold text-[#0F172A]">
                Popular Public Collections
              </h3>
              {collections.length === 0 ? (
                <p className="text-[#6B7280]">No public collections shared yet.</p>
              ) : (
                collections.map((col) => (
                  <div key={String(col.id)} className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-white px-3 py-2">
                    <Link href={col.share_slug ? `/collections/${col.share_slug}` : "/community"} className="font-semibold hover:text-[#315CF5]">
                      {String(col.name)}
                    </Link>
                    <button type="button" onClick={() => void followCollection(String(col.id))} className="text-[11px] font-semibold text-[#315CF5]">
                      + Follow
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-sm font-bold text-[#0F172A]">Creator Recommendations</h3>
                <Link href="/community/creators" className="text-[#315CF5] underline">Join</Link>
              </div>
              {creators.length === 0 ? (
                <p className="text-[#6B7280]">Creator profiles appear once applications are approved.</p>
              ) : (
                creators.map((cr) => (
                  <Link key={String(cr.user_id)} href={`/community/${cr.username}`} className="flex items-center justify-between rounded-lg border border-[#E5E7EB] px-3 py-2 hover:border-[#0F172A]">
                    <span className="font-semibold">@{String(cr.username)}</span>
                    <span className="text-[#6B7280]">{String(cr.followers_count)} followers</span>
                  </Link>
                ))
              )}
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-2">
              <h3 className="font-heading text-sm font-bold text-[#0F172A]">Trending Brands</h3>
              {trendingBrands.slice(0, 4).map((b) => (
                <Link key={String(b.slug)} href={`/brands/${b.slug}`} className="block rounded-lg border border-[#E5E7EB] px-3 py-2 font-semibold hover:text-[#315CF5]">
                  {String(b.name)}
                </Link>
              ))}
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-2">
              <h3 className="font-heading text-sm font-bold text-[#0F172A]">Popular Products</h3>
              {popularProducts.slice(0, 4).map((p) => (
                <Link key={String(p.slug)} href={`/products/${p.slug}`} className="block rounded-lg border border-[#E5E7EB] px-3 py-2 font-semibold hover:text-[#315CF5]">
                  {String(p.title)}
                </Link>
              ))}
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-2">
              <h3 className="font-heading text-sm font-bold text-[#0F172A]">Recently Published Guides</h3>
              {recentGuides.map((g, i) => (
                <Link key={String(g.id ?? g.slug ?? i)} href={g.slug ? `/guides/${g.slug}` : "/guides"} className="block rounded-lg border border-[#E5E7EB] px-3 py-2 font-medium hover:text-[#315CF5]">
                  {String(g.title)}
                </Link>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
