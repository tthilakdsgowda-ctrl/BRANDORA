import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Account Onboarding | BRANDORA",
  robots: { index: false, follow: false },
};

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
