import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Brand Subscriptions & Advertising Pricing | BRANDORA",
  description:
    "Compare FREE, PRO, and BUSINESS brand plans plus transparent sponsorship placement rates on BRANDORA.",
  alternates: { canonical: "/pricing" },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
