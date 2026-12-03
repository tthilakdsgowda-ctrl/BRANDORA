export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function parsePagination(searchParams: URLSearchParams) {
  const page = Math.max(1, Number(searchParams.get("page") ?? 1) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Number(searchParams.get("limit") ?? 12) || 12)
  );
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  return { page, limit, from, to };
}

export const STORAGE_BUCKET_RULES = {
  "brand-logos": {
    maxBytes: 2 * 1024 * 1024,
    mimeTypes: ["image/svg+xml", "image/png", "image/jpeg", "image/webp"],
  },
  "brand-banners": {
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: ["image/png", "image/jpeg", "image/webp"],
  },
  "product-images": {
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: ["image/png", "image/jpeg", "image/webp"],
  },
  "ad-creatives": {
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: ["image/png", "image/jpeg", "image/webp"],
  },
  "verification-evidence": {
    maxBytes: 10 * 1024 * 1024,
    mimeTypes: ["application/pdf", "image/png", "image/jpeg", "image/webp"],
  },
} as const;

export type AllowedBucket = keyof typeof STORAGE_BUCKET_RULES;
