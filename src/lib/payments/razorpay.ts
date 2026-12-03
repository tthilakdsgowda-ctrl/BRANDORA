import { createHmac, timingSafeEqual } from "node:crypto";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

export function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() &&
      process.env.RAZORPAY_KEY_SECRET?.trim()
  );
}

export function isRazorpayWebhookConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_WEBHOOK_SECRET?.trim());
}

function getRazorpayAuthHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new Error("RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured.");
  }
  const encoded = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  return `Basic ${encoded}`;
}

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  notes?: Record<string, string>;
}

/**
 * Creates a server-side Razorpay Order in smallest currency subunits (e.g. paise / cents).
 * Card/UPI details never touch BRANDORA servers.
 */
export async function createRazorpayOrder(params: {
  amountSubunits: number;
  currency: string;
  receipt: string;
  notes: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  const res = await fetch(`${RAZORPAY_API_BASE}/orders`, {
    method: "POST",
    headers: {
      Authorization: getRazorpayAuthHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: params.amountSubunits,
      currency: params.currency.toUpperCase(),
      receipt: params.receipt.slice(0, 40),
      notes: params.notes,
    }),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(
      json?.error?.description ?? "Razorpay order initialization failed."
    );
  }
  return json as RazorpayOrderResponse;
}

export async function fetchRazorpayPayment(paymentId: string): Promise<{
  id: string;
  order_id: string;
  status: string;
  amount: number;
  currency: string;
}> {
  const res = await fetch(
    `${RAZORPAY_API_BASE}/payments/${encodeURIComponent(paymentId)}`,
    {
      method: "GET",
      headers: { Authorization: getRazorpayAuthHeader() },
    }
  );
  const json = await res.json();
  if (!res.ok) {
    throw new Error(
      json?.error?.description ?? "Failed to retrieve Razorpay payment."
    );
  }
  return json;
}

export async function createRazorpayRefund(params: {
  paymentId: string;
  amountSubunits?: number;
  notes?: Record<string, string>;
}): Promise<{ id: string; status: string; amount: number }> {
  const payload: Record<string, unknown> = {};
  if (params.amountSubunits && params.amountSubunits > 0) {
    payload.amount = params.amountSubunits;
  }
  if (params.notes) {
    payload.notes = params.notes;
  }

  const res = await fetch(
    `${RAZORPAY_API_BASE}/payments/${encodeURIComponent(params.paymentId)}/refund`,
    {
      method: "POST",
      headers: {
        Authorization: getRazorpayAuthHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );
  const json = await res.json();
  if (!res.ok) {
    throw new Error(
      json?.error?.description ?? "Razorpay refund API error."
    );
  }
  return json;
}

/**
 * Verifies Razorpay Checkout signature (`razorpay_order_id|razorpay_payment_id`).
 */
export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret?: string;
}): boolean {
  const secret = (params.keySecret ?? process.env.RAZORPAY_KEY_SECRET ?? "").trim();
  if (!secret || !params.orderId || !params.paymentId || !params.signature) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${params.orderId}|${params.paymentId}`, "utf8")
    .digest("hex");

  try {
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(params.signature.trim(), "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Verifies Razorpay Webhook signature (`X-Razorpay-Signature`) against raw body.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;

  const expected = createHmac("sha256", webhookSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  try {
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(signatureHeader.trim(), "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
