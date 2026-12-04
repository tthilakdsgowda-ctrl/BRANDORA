import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "BRANDORA Business Network — Global B2B Supplier & Manufacturer Directory",
  description:
    "Discover verified global manufacturers, suppliers, wholesalers, distributors, private-label partners, packaging companies, and logistics providers.",
  alternates: { canonical: "/business-network" },
};

export default function BusinessNetworkLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
