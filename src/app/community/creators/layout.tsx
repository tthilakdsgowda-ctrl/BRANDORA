import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "BRANDORA Creators — Brand Discovery Creators & Collections",
  description:
    "Apply to become a BRANDORA Creator, share transparent brand and product recommendations, and grow public collections.",
  alternates: { canonical: "/community/creators" },
};

export default function CreatorsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
