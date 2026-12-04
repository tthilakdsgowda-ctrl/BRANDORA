import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Report Copyright, Trademark or Abuse | BRANDORA",
  description:
    "Submit intellectual property infringement notices, brand impersonation reports, or misleading advertisement flags to BRANDORA Trust & Safety.",
  alternates: { canonical: "/legal/report-ip" },
};

export default function ReportIpLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
