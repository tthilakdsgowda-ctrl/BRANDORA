"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ExternalLink, Send, Sparkles, X, ShieldCheck } from "lucide-react";
import type {
  ExtractedNlIntent,
  GroundedBrandMatch,
  GroundedProductMatch,
} from "@/lib/ai/engine";
import { formatUsd } from "@/data/catalog";
import { trackDiscoveryEvent } from "@/lib/analytics/trackClient";

interface ChatMessage {
  role: "assistant" | "user";
  text: string;
  querySource?: string;
  extracted?: ExtractedNlIntent;
  recommendations?: GroundedProductMatch[];
  alternativeBrands?: GroundedBrandMatch[];
}

export function AIShoppingAssistant() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [lastQuery, setLastQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hello — I am the BRANDORA AI Shopping Assistant. Ask for products or brands by category, country, budget, or alternatives (e.g., 'Find fashion brands in India' or 'Running shoes under $120'). Every result comes strictly from verified platform records.",
    },
  ]);

  const handleSend = async (
    preset?: string,
    filtersOverride?: Partial<ExtractedNlIntent>
  ) => {
    const query = (preset ?? input).trim();
    if (!query || loading) return;
    if (!preset) setInput("");
    setLastQuery(query);

    setMessages((prev) => [
      ...prev,
      {
        role: "user",
        text: filtersOverride ? `${query} (adjusted filters)` : query,
      },
    ]);
    setLoading(true);
    trackDiscoveryEvent({
      eventType: "search_query",
      searchQuery: query,
      metadata: { source: "ai_assistant" },
    });

    try {
      const res = await fetch("/api/discovery/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, filters: filtersOverride }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", text: data.error ?? "Assistant request failed." },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.reply,
          querySource: query,
          extracted: data.extracted,
          recommendations: data.recommendations ?? [],
          alternativeBrands: data.alternativeBrands ?? [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "Network error contacting the AI discovery assistant.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open BRANDORA AI Shopping Assistant"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-[#C9A45C]/50 bg-[#111111] px-4 py-3 text-[13.5px] font-medium text-white shadow-lg transition-transform hover:-translate-y-0.5 focus-ring"
      >
        <Sparkles className="h-4 w-4 text-[#C9A45C]" aria-hidden="true" />
        <span>AI Shopping Assistant</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="BRANDORA AI Shopping Assistant"
          className="fixed bottom-20 right-5 z-50 flex w-[min(440px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-[#E2E5EB] bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between bg-[#0B0D12] px-4 py-3.5 text-white">
            <div>
              <p className="font-heading text-sm font-bold">
                BRANDORA AI Shopping Assistant
              </p>
              <p className="text-[11px] text-[#9CA3AF]">
                Real database discovery · Modifiable NLU filters
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
              className="rounded-lg p-1 text-[#9CA3AF] hover:bg-white/10 hover:text-white focus-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Quick Example Prompts */}
          <div className="flex flex-wrap gap-1.5 border-b border-[#ECEEF2] bg-[#F5F6F8] px-3 py-2">
            {[
              "Find fashion brands in India",
              "Show running shoes under $120",
              "Find premium skincare products",
              "Alternatives to Maison Solis",
              "Find electronics brands from Japan",
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSend(q)}
                className="rounded-full border border-[#E2E5EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111111] hover:border-[#315CF5]"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="h-80 space-y-3 overflow-y-auto bg-white p-4">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#315CF5] text-white"
                      : "border border-[#E2E5EB] bg-[#F5F6F8] text-[#111111]"
                  }`}
                >
                  {m.text}
                </div>

                {/* Modifiable Extracted NLU Filter Chips */}
                {m.extracted &&
                  (m.extracted.category ||
                    m.extracted.country ||
                    m.extracted.maxPrice !== null) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {m.extracted.category && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSend(m.querySource || lastQuery, {
                              ...m.extracted,
                              category: null,
                            })
                          }
                          title="Click to clear category filter"
                          className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-semibold text-[#315CF5] hover:bg-rose-50 hover:text-rose-700"
                        >
                          Category: {m.extracted.category} ×
                        </button>
                      )}
                      {m.extracted.country && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSend(m.querySource || lastQuery, {
                              ...m.extracted,
                              country: null,
                            })
                          }
                          title="Click to clear country filter"
                          className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-semibold text-[#111111] hover:bg-rose-50 hover:text-rose-700"
                        >
                          Origin: {m.extracted.country} ×
                        </button>
                      )}
                      {m.extracted.maxPrice !== null && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSend(m.querySource || lastQuery, {
                              ...m.extracted,
                              maxPrice: null,
                            })
                          }
                          title="Click to remove budget cap"
                          className="rounded-full bg-[#FAF6EE] px-2 py-0.5 text-[10px] font-semibold text-[#9E7935] hover:bg-rose-50 hover:text-rose-700"
                        >
                          Max: {m.extracted.currency} {m.extracted.maxPrice} ×
                        </button>
                      )}
                    </div>
                  )}

                {/* Grounded Product Cards */}
                {m.recommendations && m.recommendations.length > 0 && (
                  <div className="mt-2 flex w-full flex-col gap-2">
                    {m.recommendations.map((rec) => (
                      <div
                        key={rec.productId}
                        className="rounded-xl border border-[#E2E5EB] bg-white p-3 text-xs"
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E2E5EB] bg-[#F5F6F8] font-heading text-xs font-bold text-[#0F172A]">
                            {rec.imageUrl ? (
                              <img
                                src={rec.imageUrl}
                                alt={rec.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              rec.brandName.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                href={rec.productPath}
                                onClick={() => setOpen(false)}
                                className="font-semibold text-[#111111] hover:text-[#315CF5]"
                              >
                                {rec.title}
                              </Link>
                              <span className="shrink-0 font-bold text-[#315CF5]">
                                {formatUsd(rec.price)} {rec.currency}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#6B7280]">
                              <Link
                                href={`/brands/${rec.brandSlug}`}
                                onClick={() => setOpen(false)}
                                className="underline hover:text-[#111111]"
                              >
                                {rec.brandName}
                              </Link>{" "}
                              · {rec.availability}
                              {rec.isSponsored && (
                                <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-900">
                                  SPONSORED
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="mt-2 flex items-center justify-between border-t border-[#ECEEF2] pt-2">
                          <Link
                            href={rec.productPath}
                            onClick={() => setOpen(false)}
                            className="text-[11px] font-medium text-[#6B7280] hover:text-[#111111]"
                          >
                            Product Details
                          </Link>
                          <a
                            href={rec.officialStoreUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              trackDiscoveryEvent({
                                eventType: "official_website_click",
                                productId: rec.productId,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#315CF5] hover:underline"
                          >
                            Official Store
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Grounded Brand / Alternative Brand Matches */}
                {m.alternativeBrands && m.alternativeBrands.length > 0 && (
                  <div className="mt-2 flex w-full flex-col gap-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      Matching &amp; Alternative Brands
                    </p>
                    {m.alternativeBrands.map((b) => (
                      <div
                        key={b.brandId}
                        className="flex items-center justify-between rounded-lg border border-[#E2E5EB] bg-[#F5F7FA] px-3 py-2 text-xs"
                      >
                        <div>
                          <Link
                            href={`/brands/${b.slug}`}
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1 font-semibold text-[#0F172A] hover:underline"
                          >
                            {b.name}
                            {b.isVerified && (
                              <ShieldCheck className="h-3 w-3 text-[#315CF5]" />
                            )}
                          </Link>
                          <p className="text-[10px] text-[#6B7280]">{b.country}</p>
                        </div>
                        <a
                          href={b.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-medium text-[#315CF5] hover:underline"
                        >
                          Visit ↗
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && <p className="text-xs text-[#6B7280]">Searching catalog...</p>}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex gap-2 border-t border-[#ECEEF2] bg-[#F5F6F8] p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask e.g. Find fashion brands in India..."
              aria-label="Ask AI Shopping Assistant"
              className="flex-1 rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 text-xs text-[#111111] focus:border-[#315CF5] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              aria-label="Send message"
              className="inline-flex items-center justify-center rounded-lg bg-[#315CF5] px-3 text-white hover:bg-[#244CE0] disabled:opacity-50 focus-ring"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
