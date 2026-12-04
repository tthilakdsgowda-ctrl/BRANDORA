import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type EnterpriseRole =
  | "owner"
  | "administrator"
  | "manager"
  | "marketing_manager"
  | "analyst"
  | "developer";

export type EnterprisePermission =
  | "enterprise.manage"
  | "team.manage"
  | "brands.manage"
  | "products.manage"
  | "integrations.manage"
  | "keys.manage"
  | "webhooks.manage"
  | "analytics.read"
  | "billing.manage";

export const ENTERPRISE_ROLE_PERMISSIONS: Record<
  EnterpriseRole,
  Set<EnterprisePermission>
> = {
  owner: new Set<EnterprisePermission>([
    "enterprise.manage",
    "team.manage",
    "brands.manage",
    "products.manage",
    "integrations.manage",
    "keys.manage",
    "webhooks.manage",
    "analytics.read",
    "billing.manage",
  ]),
  administrator: new Set<EnterprisePermission>([
    "team.manage",
    "brands.manage",
    "products.manage",
    "integrations.manage",
    "keys.manage",
    "webhooks.manage",
    "analytics.read",
    "billing.manage",
  ]),
  manager: new Set<EnterprisePermission>([
    "brands.manage",
    "products.manage",
    "integrations.manage",
    "analytics.read",
  ]),
  marketing_manager: new Set<EnterprisePermission>([
    "brands.manage",
    "analytics.read",
  ]),
  analyst: new Set<EnterprisePermission>(["analytics.read"]),
  developer: new Set<EnterprisePermission>([
    "products.manage",
    "integrations.manage",
    "keys.manage",
    "webhooks.manage",
    "analytics.read",
  ]),
};

export const SUPPORTED_API_SCOPES = [
  "read:brands",
  "read:products",
  "read:categories",
  "read:search",
  "read:merchants",
  "write:catalogue",
  "read:analytics",
  "manage:webhooks",
] as const;

export const SUPPORTED_WEBHOOK_EVENTS = [
  "brand.created",
  "brand.updated",
  "product.created",
  "product.updated",
  "product.removed",
  "catalogue.sync.completed",
  "campaign.approved",
  "integration.failed",
] as const;

export type EcommercePlatformKey =
  | "shopify"
  | "woocommerce"
  | "adobe_commerce"
  | "bigcommerce"
  | "custom";

export const ECOMMERCE_PLATFORM_SPECS: Record<
  EcommercePlatformKey,
  {
    name: string;
    authMethod: string;
    oauthMode: "oauth2" | "api_token" | "webhook_feed";
    docsNote: string;
    requiredEnv: string[];
  }
> = {
  shopify: {
    name: "Shopify",
    authMethod: "Shopify Admin OAuth 2.0",
    oauthMode: "oauth2",
    docsNote: "Uses official Shopify OAuth storefront/admin scopes (`read_products`). Never collects Shopify account passwords.",
    requiredEnv: ["SHOPIFY_CLIENT_ID", "SHOPIFY_CLIENT_SECRET"],
  },
  woocommerce: {
    name: "WooCommerce",
    authMethod: "WooCommerce REST v3 OAuth / Scoped Read Key",
    oauthMode: "api_token",
    docsNote: "Connects via store-authorized WooCommerce read-only REST API keys over HTTPS.",
    requiredEnv: ["WOOCOMMERCE_APP_KEY"],
  },
  adobe_commerce: {
    name: "Adobe Commerce (Magento)",
    authMethod: "Adobe Commerce OAuth 1.0a / Bearer Integration Token",
    oauthMode: "oauth2",
    docsNote: "Uses dedicated Magento Integration access token scoped strictly to catalog read/sync.",
    requiredEnv: ["ADOBE_COMMERCE_INTEGRATION_SECRET"],
  },
  bigcommerce: {
    name: "BigCommerce",
    authMethod: "BigCommerce OAuth 2.0 Catalog API",
    oauthMode: "oauth2",
    docsNote: "Requires store hash + OAuth client credentials with `store_v2_products_read_only`.",
    requiredEnv: ["BIGCOMMERCE_CLIENT_ID", "BIGCOMMERCE_CLIENT_SECRET"],
  },
  custom: {
    name: "Custom Ecommerce Platform",
    authMethod: "Signed HTTPS Feed / REST Connector Token",
    oauthMode: "webhook_feed",
    docsNote: "Validates HTTPS endpoint or bearer token without storing user passwords.",
    requiredEnv: [],
  },
};

export function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey.trim(), "utf8").digest("hex");
}

export function generateApiKeyCredential(): {
  plaintextKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const tokenPart = randomBytes(24).toString("hex");
  const plaintextKey = `brd_live_${tokenPart}`;
  return {
    plaintextKey,
    keyPrefix: plaintextKey.slice(0, 16),
    keyHash: hashApiKey(plaintextKey),
  };
}

export function generateWebhookSigningSecret(): string {
  return `whsec_${randomBytes(24).toString("hex")}`;
}

export function signEnterpriseWebhookPayload(
  secret: string,
  timestampSec: number,
  rawBody: string
): string {
  return createHmac("sha256", secret)
    .update(`${timestampSec}.${rawBody}`, "utf8")
    .digest("hex");
}

export function verifyEnterpriseWebhookSignature(params: {
  secret: string;
  signatureHeader: string;
  timestampHeader: string;
  rawBody: string;
  toleranceSeconds?: number;
}): { valid: boolean; reason?: string } {
  const ts = Number(params.timestampHeader);
  const tolerance = params.toleranceSeconds ?? 300;
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > tolerance) {
    return { valid: false, reason: "Webhook timestamp outside replay tolerance window." };
  }
  const expected = signEnterpriseWebhookPayload(params.secret, ts, params.rawBody);
  try {
    const cleanSig = params.signatureHeader.replace(/^sha256=/i, "").trim();
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(cleanSig, "hex");
    return a.length === b.length && timingSafeEqual(a, b)
      ? { valid: true }
      : { valid: false, reason: "Signature mismatch." };
  } catch {
    return { valid: false, reason: "Malformed signature header." };
  }
}

export function computeExponentialBackoffMs(attemptNumber: number): number {
  const baseMs = 30 * 1000; // 30s -> 60s -> 120s -> 240s capped at 1h
  return Math.min(3600 * 1000, baseMs * Math.pow(2, Math.max(0, attemptNumber - 1)));
}

export function parseSimpleXmlProducts(xmlText: string): {
  title: string;
  sku?: string;
  price: number;
  currency?: string;
  officialStoreUrl: string;
  description?: string;
  action?: "upsert" | "remove";
}[] {
  const items: {
    title: string;
    sku?: string;
    price: number;
    currency?: string;
    officialStoreUrl: string;
    description?: string;
    action?: "upsert" | "remove";
  }[] = [];

  const blocks = xmlText.match(/<product>[\s\S]*?<\/product>/gi) ?? [];
  const readTag = (block: string, tag: string): string => {
    const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, "i"));
    return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim() : "";
  };

  for (const block of blocks.slice(0, 500)) {
    const title = readTag(block, "title");
    const officialStoreUrl = readTag(block, "officialStoreUrl") || readTag(block, "url");
    const rawPrice = Number(readTag(block, "price") || "0");
    if (title || readTag(block, "sku")) {
      items.push({
        title,
        sku: readTag(block, "sku") || undefined,
        price: Number.isFinite(rawPrice) ? rawPrice : 0,
        currency: (readTag(block, "currency") || "USD").toUpperCase(),
        officialStoreUrl,
        description: readTag(block, "description") || "",
        action: readTag(block, "action") === "remove" ? "remove" : "upsert",
      });
    }
  }
  return items;
}
