"use client";

import React from "react";
import Link from "next/link";

export default function GlobalRootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="bg-white text-[#111111] antialiased">
        <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-rose-600">
            Service Recovery
          </p>
          <h1 className="mb-3 text-2xl font-bold">
            BRANDORA encountered an unexpected interruption.
          </h1>
          <p className="mb-6 text-sm text-[#6B7280]">
            No data was lost. You can retry loading the page or return to the homepage.
            {error.digest ? ` Reference: ${error.digest}` : ""}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B]"
            >
              Retry
            </button>
            <Link
              href="/"
              className="rounded-lg border border-[#E5E7EB] px-5 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F5F7FA]"
            >
              Return Home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
