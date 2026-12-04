export const COMMUNITY_POST_TYPES = [
  { value: "brand_recommendation", label: "Brand Recommendation" },
  { value: "product_discovery", label: "Product Discovery" },
  { value: "fashion_inspiration", label: "Fashion Inspiration" },
  { value: "technology_discovery", label: "Technology Discovery" },
  { value: "lifestyle_discovery", label: "Lifestyle Discovery" },
  { value: "shopping_guide", label: "Shopping Guide" },
] as const;

export const DISCLOSURE_BADGES: Record<
  "organic" | "sponsored" | "affiliate" | "paid_partnership",
  { label: string; style: string }
> = {
  organic: {
    label: "Organic Discovery",
    style: "bg-[#F5F7FA] text-[#4B5563] border-[#E5E7EB]",
  },
  sponsored: {
    label: "SPONSORED",
    style: "bg-amber-100 text-amber-900 border-amber-300",
  },
  affiliate: {
    label: "Affiliate Link Included",
    style: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  paid_partnership: {
    label: "Paid Brand Partnership",
    style: "bg-rose-50 text-rose-800 border-rose-200",
  },
};

export function isValidUsername(u: string): boolean {
  return /^[a-z0-9_]{3,30}$/.test(u.trim().toLowerCase());
}
