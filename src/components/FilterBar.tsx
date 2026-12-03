"use client";

import React from "react";
import { RotateCcw } from "lucide-react";

interface FilterBarProps {
  children: React.ReactNode;
  onReset?: () => void;
  hasActiveFilters?: boolean;
}

export function FilterBar({
  children,
  onReset,
  hasActiveFilters = false,
}: FilterBarProps) {
  return (
    <div className="mb-7 rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-4">
      <div className="flex flex-wrap items-center gap-3">{children}</div>
      {hasActiveFilters && onReset && (
        <div className="mt-3 flex justify-end border-t border-[#E2E5EB] pt-2.5">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#315CF5] hover:text-[#244CE0] focus-ring rounded"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset all filters
          </button>
        </div>
      )}
    </div>
  );
}
