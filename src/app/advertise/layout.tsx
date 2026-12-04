import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Advertise on BRANDORA | Sponsored Brand Placements",
  description:
    "Launch moderated homepage banners, featured brand cards, and sponsored product placements with strict disclosures and analytics.",
  alternates: { canonical: "/advertise" },
};

export default function AdvertiseLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
