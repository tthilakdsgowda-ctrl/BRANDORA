import React from "react";
import { LinkButton } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-[640px] flex-col items-center justify-center px-5 text-center">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#315CF5]">
        404 · Page Not Found
      </p>
      <h1 className="mb-3 font-heading text-3xl font-bold text-[#111111]">
        We couldn’t find that brand or product page.
      </h1>
      <p className="mb-7 text-sm text-[#6B7280]">
        The listing may have moved or is not part of the current sample catalog. Explore our active brand directory or search all products.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <LinkButton href="/" variant="primary">
          Return Home
        </LinkButton>
        <LinkButton href="/brands" variant="outline">
          Explore Brands
        </LinkButton>
      </div>
    </div>
  );
}
