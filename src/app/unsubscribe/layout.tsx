import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Unsubscribe & Email Consent | BRANDORA",
  robots: { index: false, follow: false },
};

export default function UnsubscribeLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
