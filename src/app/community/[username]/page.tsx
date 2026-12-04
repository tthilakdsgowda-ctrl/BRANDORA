"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Lock, UserPlus, Ban, Flag } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function CommunityMemberProfilePage() {
  const params = useParams<{ username: string }>();
  const username = params?.username ?? "";

  const [loading, setLoading] = useState(true);
  const [isPrivate, setIsPrivate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [posts, setPosts] = useState<Array<Record<string, unknown>>>([]);
  const [collections, setCollections] = useState<Array<Record<string, unknown>>>([]);
  const [isFollowing, setIsFollowing] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!username) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/community/profiles?username=${encodeURIComponent(username)}`,
        { cache: "no-store" }
      );
      const d = await res.json();
      if (res.status === 403 && d.isPrivate) {
        setIsPrivate(true);
        return;
      }
      if (!res.ok) {
        setError(d.error ?? "Profile not found.");
        return;
      }
      setProfile(d.profile);
      setPosts(d.posts ?? []);
      setCollections(d.publicCollections ?? []);
      setIsFollowing(Boolean(d.isFollowing));
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function memberAction(action: "follow" | "unfollow" | "block" | "report") {
    if (!profile?.user_id) return;
    const res = await fetch("/api/community/profiles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        targetUserId: profile.user_id,
        reason: action === "report" ? "abuse" : undefined,
      }),
    });
    if (res.ok) {
      await loadProfile();
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-4xl px-4 py-16 text-sm text-[#6B7280]">Loading member profile...</div>;
  }

  if (isPrivate) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Lock className="mx-auto h-10 w-10 text-[#6B7280]" />
        <h1 className="mt-4 font-heading text-2xl font-bold text-[#0F172A]">Private Community Profile</h1>
        <p className="mt-2 text-sm text-[#6B7280]">@{username} has restricted public visibility on their profile.</p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-[#6B7280]">
        {error ?? "Member not found."}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
              {String(profile.display_name)}{" "}
              <span className="text-sm font-normal text-[#6B7280]">@{String(profile.username)}</span>
            </h1>
            <p className="mt-2 text-sm text-[#374151]">{String(profile.bio || "BRANDORA Discovery Member")}</p>
            <p className="mt-2 text-xs text-[#6B7280]">
              {String(profile.country || "Global")} · {String(profile.followers_count)} followers ·{" "}
              {String(profile.following_count)} following
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={isFollowing ? "outline" : "primary"}
              onClick={() => void memberAction(isFollowing ? "unfollow" : "follow")}
            >
              <UserPlus className="mr-1 h-3.5 w-3.5" />
              {isFollowing ? "Unfollow" : "Follow"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => void memberAction("block")}>
              <Ban className="mr-1 h-3.5 w-3.5" />
              Block
            </Button>
            <Button size="sm" variant="outline" onClick={() => void memberAction("report")}>
              <Flag className="mr-1 h-3.5 w-3.5" />
              Report
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-3">
          <h2 className="font-heading text-base font-bold">Public Collections ({collections.length})</h2>
          {collections.map((c) => (
            <Link key={String(c.id)} href={c.share_slug ? `/collections/${c.share_slug}` : "/community"} className="block rounded-xl border border-[#E5E7EB] p-3 text-xs font-semibold hover:border-[#315CF5]">
              {String(c.name)}
            </Link>
          ))}
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-3">
          <h2 className="font-heading text-base font-bold">Published Posts ({posts.length})</h2>
          {posts.map((p) => (
            <div key={String(p.id)} className="rounded-xl border border-[#E5E7EB] p-3 text-xs">
              <p className="font-semibold">{String(p.title)}</p>
              <p className="mt-1 text-[#6B7280]">{String(p.description)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
