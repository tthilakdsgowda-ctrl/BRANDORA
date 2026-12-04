import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  checkAdminRateLimit,
  requireAdminPermission,
} from "@/lib/admin/rbac";
import { processProviderRefund } from "@/lib/payments/providerRouter";

export async function POST(request: Request) {
  const { errorResponse, session } = await requireAdminPermission(
    "payments.refund"
  );
  if (errorResponse || !session) return errorResponse!;

  const limit = checkAdminRateLimit(session.userId, "refund", 20);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Refund rate limit exceeded." }, { status: 429 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const paymentId = String(body.paymentId ?? "").trim();
  const reason =
    typeof body.reason === "string" && body.reason.trim()
      ? body.reason.trim()
      : "Administrator approved refund";

  if (!paymentId) {
    return NextResponse.json(
      { error: "paymentId is required." },
      { status: 400 }
    );
  }

  try {
    const res = await processProviderRefund(admin, {
      paymentId,
      reason,
      actorUserId: session.userId,
    });
    return NextResponse.json(res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Refund failed.";
    const status = msg.includes("not configured") || msg.includes("required to refund") ? 503 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
