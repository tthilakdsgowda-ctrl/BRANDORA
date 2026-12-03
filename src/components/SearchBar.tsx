"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { SearchSuggestion } from "@/lib/discovery/engine";
import { trackDiscoveryEvent } from "@/lib/analytics/trackClient";

interface SearchBarProps {
  initialQuery?: string;
  placeholder?: string;
  size?: "md" | "lg";
  onQueryChange?: (q: string) => void;
  submitToSearchPage?: boolean;
  className?: string;
}

export function SearchBar({
  initialQuery = "",
  placeholder = "Search brands, products, countries, or categories...",
  size = "lg",
  onQueryChange,
  submitToSearchPage = true,
  className = "",
}: SearchBarProps) {
  const [query, setQuery] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  // Debounced live search suggestions
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/discovery/suggestions?q=${encodeURIComponent(trimmed)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions?: SearchSuggestion[] };
        setSuggestions(data.suggestions ?? []);
        setOpen(true);
      } catch {
        setSuggestions([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setOpen(false);
    const trimmed = query.trim();
    if (trimmed) {
      trackDiscoveryEvent({ eventType: "search_query", searchQuery: trimmed });
    }
    if (!submitToSearchPage) return;
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Search BRANDORA"
        className={`flex flex-col sm:flex-row sm:items-center gap-2.5 rounded-2xl border border-[#E2E5EB] bg-white shadow-card focus-within:border-[#315CF5] focus-within:ring-4 focus-within:ring-[#315CF5]/15 ${
          size === "lg" ? "p-2 sm:pl-5" : "p-1.5 sm:pl-4"
        }`}
      >
        <div className="flex flex-1 items-center gap-3 px-2 sm:px-0">
          <Search className="h-5 w-5 shrink-0 text-[#6B7280]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onFocus={() => {
              if (suggestions.length > 0) setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              onQueryChange?.(e.target.value);
            }}
            placeholder={placeholder}
            aria-label="Search query"
            autoComplete="off"
            className={`w-full bg-transparent text-[#111111] placeholder:text-[#6B7280] focus:outline-none ${
              size === "lg" ? "py-2 text-[15px]" : "py-1.5 text-sm"
            }`}
          />
        </div>
        {submitToSearchPage && (
          <Button type="submit" variant="primary" size={size === "lg" ? "md" : "sm"}>
            Search Platform
          </Button>
        )}
      </form>

      {open && suggestions.length > 0 && (
        <div
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-2xl border border-[#E2E5EB] bg-white shadow-xl"
        >
          {suggestions.map((s) => (
            <Link
              key={`${s.type}-${s.label}`}
              href={s.href}
              onClick={() => {
                setOpen(false);
                trackDiscoveryEvent({
                  eventType: "search_result_click",
                  searchQuery: query.trim(),
                  metadata: { suggestionType: s.type, label: s.label },
                });
              }}
              className="flex items-center justify-between border-b border-[#ECEEF2] px-4 py-2.5 text-sm last:border-none hover:bg-[#F5F6F8]"
            >
              <div>
                <p className="font-medium text-[#111111]">{s.label}</p>
                <p className="text-xs text-[#6B7280]">{s.subtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#F5F6F8] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  {s.type}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#315CF5]" aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
