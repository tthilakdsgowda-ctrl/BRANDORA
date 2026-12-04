import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Global Brand Directory | BRANDORA",
  description:
    "Browse verified global brands across fashion, electronics, beauty, lifestyle, jewellery, and independent luxury storefronts.",
  alternates: { canonical: "/brands" },
};

export default function BrandsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
