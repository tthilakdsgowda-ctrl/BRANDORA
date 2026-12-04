import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Register Your Brand | BRANDORA",
  robots: { index: false, follow: false },
};

export default function BrandRegisterLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
