"use client";

import { useState } from "react";
import { Share2, Check, Copy } from "lucide-react";
import { buildSocialShareUrls } from "@/lib/growth/core";

interface SocialShareBarProps {
  path: string;
  title: string;
}

export function SocialShareBar({ path, title }: SocialShareBarProps) {
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://brandora.example";
  const fullUrl = `${origin.replace(/\/+$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
  const urls = buildSocialShareUrls(fullUrl, title);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 py-2.5 text-xs">
      <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
        <Share2 className="h-3.5 w-3.5 text-[#C9A227]" />
        Share:
      </span>
      <a
        href={urls.x}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 font-medium text-[#0F172A] hover:border-[#0F172A]"
      >
        X / Twitter
      </a>
      <a
        href={urls.linkedin}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 font-medium text-[#0F172A] hover:border-[#0F172A]"
      >
        LinkedIn
      </a>
      <a
        href={urls.whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 font-medium text-[#0F172A] hover:border-[#0F172A]"
      >
        WhatsApp
      </a>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 font-medium text-[#0F172A] hover:border-[#0F172A]"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-600" />
            Copied
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            Copy Link
          </>
        )}
      </button>
    </div>
  );
}
