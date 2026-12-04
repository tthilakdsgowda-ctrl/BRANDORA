import type { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const cleanHandle = username.replace(/^@/, "");
  const canonicalUrl = `https://brandora.com/community/${encodeURIComponent(cleanHandle)}`;

  return {
    title: `@${cleanHandle} — BRANDORA Community Profile`,
    description: `Explore @${cleanHandle}'s brand recommendations, curated product collections, and community discoveries on BRANDORA.`,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `@${cleanHandle} on BRANDORA Community`,
      description: `Brand recommendations, collections, and social discoveries from @${cleanHandle}.`,
      url: canonicalUrl,
      type: "profile",
    },
    twitter: {
      card: "summary",
      title: `@${cleanHandle} — BRANDORA Community`,
      description: `Brand recommendations and collections from @${cleanHandle}.`,
    },
  };
}

export default function CommunityProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
