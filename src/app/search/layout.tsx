import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Search Brands & Products | BRANDORA",
  robots: {
    index: false,
    follow: true,
  },
};

export default function SearchLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
