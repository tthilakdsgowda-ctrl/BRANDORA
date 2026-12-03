import React from "react";
import type { ProductArtType } from "@/types/brandora";

export function ProductArt({
  type,
  variant = 0,
  className = "w-full h-full",
}: {
  type: ProductArtType;
  variant?: number;
  className?: string;
}) {
  const tint = variant === 1 ? "#315CF5" : variant === 2 ? "#C9A45C" : "#111111";

  switch (type) {
    case "headphones":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="132" rx="52" ry="8" fill="#111111" fillOpacity="0.08" />
          <path d="M54 84C54 53 74 30 100 30C126 30 146 53 146 84" stroke={tint} strokeWidth="10" strokeLinecap="round" />
          <path d="M62 76C62 52 79 36 100 36C121 36 138 52 138 76" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
          <rect x="40" y="76" width="22" height="44" rx="11" fill={tint} />
          <rect x="138" y="76" width="22" height="44" rx="11" fill={tint} />
          <rect x="57" y="81" width="9" height="34" rx="4.5" fill="#9CA3AF" />
          <rect x="134" y="81" width="9" height="34" rx="4.5" fill="#9CA3AF" />
          <circle cx="51" cy="98" r="3" fill="#C9A45C" />
          <circle cx="149" cy="98" r="3" fill="#C9A45C" />
        </svg>
      );
    case "coat":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="135" rx="46" ry="7" fill="#111111" fillOpacity="0.08" />
          <path d="M74 26L100 34L126 26L146 54L135 126H65L54 54L74 26Z" fill={tint} />
          <path d="M84 26L100 54L116 26" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2.5" />
          <line x1="100" y1="54" x2="100" y2="126" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="2" />
          <rect x="74" y="74" width="52" height="7" rx="2" fill="#C9A45C" fillOpacity="0.85" />
        </svg>
      );
    case "lamp":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="133" rx="48" ry="7" fill="#111111" fillOpacity="0.08" />
          <path d="M58 58H142L126 110H74L58 58Z" fill="#C9A45C" fillOpacity="0.14" />
          <rect x="95" y="48" width="10" height="78" rx="3" fill={tint} />
          <rect x="66" y="122" width="68" height="10" rx="5" fill={tint} />
          <rect x="52" y="34" width="96" height="16" rx="8" fill={tint} />
          <rect x="64" y="48" width="72" height="3" rx="1.5" fill="#C9A45C" />
          <circle cx="118" cy="122" r="4" fill="#C9A45C" />
        </svg>
      );
    case "watch":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="134" rx="34" ry="6" fill="#111111" fillOpacity="0.08" />
          <rect x="82" y="18" width="36" height="114" rx="6" fill="#334155" />
          <circle cx="100" cy="75" r="36" fill={tint} stroke="#CBD5E1" strokeWidth="4" />
          <circle cx="100" cy="75" r="28" fill="#0B0D12" />
          <line x1="100" y1="75" x2="100" y2="56" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="100" y1="75" x2="115" y2="82" stroke="#C9A45C" strokeWidth="2" strokeLinecap="round" />
          <circle cx="100" cy="75" r="3" fill="#FFFFFF" />
        </svg>
      );
    case "serum":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="133" rx="36" ry="6" fill="#111111" fillOpacity="0.08" />
          <rect x="74" y="54" width="52" height="76" rx="10" fill="#78350F" />
          <rect x="88" y="34" width="24" height="20" rx="3" fill={tint} />
          <rect x="93" y="20" width="14" height="16" rx="7" fill="#C9A45C" />
          <rect x="80" y="74" width="40" height="36" rx="4" fill="#FAF6EE" />
          <line x1="87" y1="88" x2="113" y2="88" stroke="#111111" strokeWidth="2.5" />
          <line x1="91" y1="96" x2="109" y2="96" stroke="#C9A45C" strokeWidth="2" />
        </svg>
      );
    case "luggage":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="136" rx="42" ry="6" fill="#111111" fillOpacity="0.08" />
          <path d="M84 36V22C84 19.8 85.8 18 88 18H112C114.2 18 116 19.8 116 22V36" stroke="#6B7280" strokeWidth="4" />
          <rect x="66" y="36" width="68" height="90" rx="12" fill={tint} />
          <line x1="82" y1="48" x2="82" y2="114" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="3" strokeLinecap="round" />
          <line x1="100" y1="48" x2="100" y2="114" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="3" strokeLinecap="round" />
          <line x1="118" y1="48" x2="118" y2="114" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="3" strokeLinecap="round" />
          <circle cx="78" cy="130" r="5" fill="#111111" />
          <circle cx="122" cy="130" r="5" fill="#111111" />
        </svg>
      );
    case "helmet":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="128" rx="54" ry="8" fill="#111111" fillOpacity="0.08" />
          <path d="M46 96C46 58 72 34 106 34C138 34 158 58 156 96L142 106H58L46 96Z" fill={tint} />
          <path d="M68 62H128" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="6" strokeLinecap="round" />
          <path d="M76 78H120" stroke="#315CF5" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );
    case "tote":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="134" rx="48" ry="6" fill="#111111" fillOpacity="0.08" />
          <path d="M78 52V36C78 24 122 24 122 36V52" stroke="#7C5E34" strokeWidth="5" strokeLinecap="round" />
          <path d="M58 52H142L134 126H66L58 52Z" fill={tint} />
          <rect x="86" y="72" width="28" height="4" rx="2" fill="#C9A45C" />
        </svg>
      );
    case "kettle":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="134" rx="50" ry="6" fill="#111111" fillOpacity="0.08" />
          <path d="M132 106C148 106 152 64 162 46" stroke={tint} strokeWidth="6" strokeLinecap="round" />
          <path d="M74 52H128L134 120H68L74 52Z" fill={tint} />
          <path d="M68 62H50C44 62 42 74 44 96L68 100" stroke="#9E7935" strokeWidth="6" strokeLinecap="round" />
          <rect x="64" y="122" width="76" height="8" rx="4" fill="#374151" />
          <circle cx="101" cy="46" r="5" fill="#C9A45C" />
        </svg>
      );
    case "speaker":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="128" rx="56" ry="8" fill="#111111" fillOpacity="0.08" />
          <rect x="44" y="64" width="112" height="54" rx="12" fill={tint} />
          <circle cx="130" cy="91" r="13" fill="#1F2937" stroke="#C9A45C" strokeWidth="2.5" />
          <circle cx="66" cy="91" r="4" fill="#315CF5" />
        </svg>
      );
    case "ring":
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="126" rx="38" ry="6" fill="#111111" fillOpacity="0.08" />
          <circle cx="100" cy="76" r="36" stroke="#C9A45C" strokeWidth="14" />
          <circle cx="100" cy="76" r="36" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="3" />
          <rect x="82" y="34" width="36" height="14" rx="4" fill="#D4B26E" />
        </svg>
      );
    case "knit":
    default:
      return (
        <svg viewBox="0 0 200 150" fill="none" className={className} aria-hidden="true">
          <ellipse cx="100" cy="133" rx="48" ry="6" fill="#111111" fillOpacity="0.08" />
          <path d="M68 32C82 40 118 40 132 32L158 58L142 74L130 62V124H70V62L58 74L42 58L68 32Z" fill={tint} />
          <path d="M80 34C92 44 108 44 120 34" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="3" />
        </svg>
      );
  }
}
