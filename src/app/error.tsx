"use client";

import React from "react";
import { Button } from "@/components/ui/Button";
import { LinkButton } from "@/components/ui/Button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-[640px] flex-col items-center justify-center px-5 text-center">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-red-600">
        Unexpected Error
      </p>
      <h1 className="mb-3 font-heading text-2xl font-bold text-[#111111]">
        Something went wrong loading this view.
      </h1>
      <p className="mb-6 text-sm text-[#6B7280]">
        Please try refreshing the view or return to the homepage.
        {error.digest ? ` Reference ID: ${error.digest}` : ""}
      </p>
      <div className="flex gap-3">
        <Button onClick={reset} variant="primary">
          Try Again
        </Button>
        <LinkButton href="/" variant="outline">
          Back to Home
        </LinkButton>
      </div>
    </div>
  );
}
