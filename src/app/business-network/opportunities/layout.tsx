import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "B2B Partnership Opportunities | BRANDORA Business Network",
  description:
    "Explore distributor, manufacturing, wholesale, retail, private-label, and international expansion partnerships across global businesses.",
  alternates: { canonical: "/business-network/opportunities" },
};

export default function BusinessOpportunitiesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
