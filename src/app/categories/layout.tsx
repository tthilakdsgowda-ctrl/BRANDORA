import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Browse Brand Categories | BRANDORA",
  description:
    "Discover top global brands organized by category: Fashion, Electronics, Beauty, Sports, Lifestyle, Home, Jewellery, and Accessories.",
  alternates: { canonical: "/categories" },
};

export default function CategoriesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
