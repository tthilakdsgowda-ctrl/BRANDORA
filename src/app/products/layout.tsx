import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Explore Global Brand Products | BRANDORA",
  description:
    "Compare featured products from verified global brands with pricing transparency and direct official storefront links.",
  alternates: { canonical: "/products" },
};

export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
