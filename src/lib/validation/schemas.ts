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
  "b2b-attachments": {
    maxBytes: 10 * 1024 * 1024,
    mimeTypes: ["application/pdf", "image/png", "image/jpeg", "image/webp"],
  },
  "community-images": {
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: ["image/png", "image/jpeg", "image/webp"],
  },
} as const;

export type AllowedBucket = keyof typeof STORAGE_BUCKET_RULES;

/**
 * Validates raw file magic bytes (and sanitizes SVG payloads) so disguised
 * HTML/script payloads cannot bypass client-supplied Content-Type headers.
 */
export function validateUploadedFileSignature(
  buffer: ArrayBuffer,
  declaredMime: string
): { valid: boolean; reason?: string } {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength === 0) {
    return { valid: false, reason: "Uploaded file is empty." };
  }

  if (declaredMime === "image/png") {
    const ok =
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47;
    return ok ? { valid: true } : { valid: false, reason: "Invalid PNG file signature." };
  }

  if (declaredMime === "image/jpeg") {
    const ok =
      bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    return ok ? { valid: true } : { valid: false, reason: "Invalid JPEG file signature." };
  }

  if (declaredMime === "image/webp") {
    const riff =
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
    return riff ? { valid: true } : { valid: false, reason: "Invalid WebP file signature." };
  }

  if (declaredMime === "application/pdf") {
    const pdf =
      bytes.length >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d;
    return pdf ? { valid: true } : { valid: false, reason: "Invalid PDF file signature." };
  }

  if (declaredMime === "image/svg+xml") {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(
      bytes.subarray(0, Math.min(bytes.length, 262144))
    );
    const trimmed = text.trim();
    if (!/<svg[\s>]/i.test(trimmed)) {
      return { valid: false, reason: "Missing <svg> root element." };
    }
    if (
      /<script\b|<foreignObject\b|\bon[a-z]+\s*=|javascript:/i.test(trimmed)
    ) {
      return {
        valid: false,
        reason: "SVG contains prohibited active scripting or event attributes.",
      };
    }
    return { valid: true };
  }

  return { valid: false, reason: "Unsupported MIME type for signature inspection." };
}
