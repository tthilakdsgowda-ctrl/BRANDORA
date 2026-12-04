import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "BRANDORA Community — Visual Brand & Product Discovery Feed",
  description:
    "Explore creator brand recommendations, product discoveries, curated public collections, and transparent shopping inspiration.",
  alternates: { canonical: "/community" },
};

export default function CommunityLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
