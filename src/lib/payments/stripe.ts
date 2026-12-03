import { createHmac, timingSafeEqual } from "node:crypto";

const STRIPE_API_BASE = "https://api.stripe.com/v1";

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function isStripeWebhookConfigured(): boolean {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

function getStripeSecretKey(): string {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not configured.");
  }
  return key;
}

export interface StripeCheckoutSessionResponse {
  id: string;
  url: string | null;
  payment_status: string;
  status: string;
  payment_intent: string | null;
  amount_total: number | null;
  currency: string | null;
  metadata?: Record<string, string>;
}

/**
 * Creates a server-verified Stripe Checkout Session via REST API v1.
 * Card data never touches BRANDORA servers.
 */
export async function createStripeCheckoutSession(params: {
  amountCents: number;
  currency: string;
  productName: string;
  description: string;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string;
  metadata: Record<string, string>;
}): Promise<StripeCheckoutSessionResponse> {
  const secretKey = getStripeSecretKey();
  const body = new URLSearchParams();
  body.set("mode", "payment");
  body.set("success_url", params.successUrl);
  body.set("cancel_url", params.cancelUrl);
  body.set("line_items[0][price_data][currency]", params.currency.toLowerCase());
  body.set("line_items[0][price_data][unit_amount]", String(params.amountCents));
  body.set("line_items[0][price_data][product_data][name]", params.productName);
  body.set(
    "line_items[0][price_data][product_data][description]",
    params.description
  );
  body.set("line_items[0][quantity]", "1");

  if (params.customerEmail) {
    body.set("customer_email", params.customerEmail);
  }
  for (const [k, v] of Object.entries(params.metadata)) {
    body.set(`metadata[${k}]`, v);
  }

  const res = await fetch(`${STRIPE_API_BASE}/checkout/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(
      json?.error?.message ?? "Stripe Checkout Session creation failed."
    );
  }
  return json as StripeCheckoutSessionResponse;
}

export async function retrieveStripeCheckoutSession(
  sessionId: string
): Promise<StripeCheckoutSessionResponse> {
  const secretKey = getStripeSecretKey();
  const res = await fetch(
    `${STRIPE_API_BASE}/checkout/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
    }
  );
  const json = await res.json();
  if (!res.ok) {
    throw new Error(
      json?.error?.message ?? "Failed to retrieve Stripe Checkout Session."
    );
  }
  return json as StripeCheckoutSessionResponse;
}

export async function createStripeRefund(params: {
  paymentIntentId: string;
  amountCents?: number;
  reason?: "duplicate" | "fraudulent" | "requested_by_customer";
}): Promise<{ id: string; status: string; amount: number }> {
  const secretKey = getStripeSecretKey();
  const body = new URLSearchParams();
  body.set("payment_intent", params.paymentIntentId);
  if (params.amountCents && params.amountCents > 0) {
    body.set("amount", String(params.amountCents));
  }
  if (params.reason) {
    body.set("reason", params.reason);
  }

  const res = await fetch(`${STRIPE_API_BASE}/refunds`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message ?? "Stripe refund failed.");
  }
  return json as { id: string; status: string; amount: number };
}

/**
 * Verifies Stripe webhook HMAC-SHA256 signature header (`t=...,v1=...`)
 * with 5-minute replay tolerance using timing-safe comparison.
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  toleranceSeconds = 300
): boolean {
  if (!signatureHeader || !webhookSecret) return false;

  const parts = signatureHeader.split(",").map((p) => p.trim());
  const timestampStr = parts
    .find((p) => p.startsWith("t="))
    ?.slice(2);
  const signatures = parts
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3));

  if (!timestampStr || signatures.length === 0) return false;

  const timestamp = Number(timestampStr);
  if (!Number.isFinite(timestamp)) return false;

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return false;
  }

  const signedPayload = `${timestampStr}.${rawBody}`;
  const expectedSig = createHmac("sha256", webhookSecret)
    .update(signedPayload, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expectedSig, "hex");
  return signatures.some((sig) => {
    try {
      const actualBuf = Buffer.from(sig, "hex");
      return (
        actualBuf.length === expectedBuf.length &&
        timingSafeEqual(actualBuf, expectedBuf)
      );
    } catch {
      return false;
    }
  });
}
