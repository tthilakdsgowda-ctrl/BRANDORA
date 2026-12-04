import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { dispatchNotification } from "@/lib/brand/serverHelpers";

/**
 * Optional Two-Factor Authentication (TOTP MFA) management via Supabase Auth.
 * Available to authenticated Customers, Brand Owners, and Administrators.
 */
export async function GET() {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    totpFactors: data?.totp ?? [],
    mfaEnabled: (data?.totp ?? []).some((f) => f.status === "verified"),
  });
}

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action = String(body.action ?? "");

  if (action === "enroll") {
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "BRANDORA Authenticator",
    });
    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? "MFA enrollment failed." },
        { status: 400 }
      );
    }
    return NextResponse.json({
      factorId: data.id,
      qrCode: data.totp?.qr_code ?? null,
      secret: data.totp?.secret ?? null,
    });
  }

  if (action === "verify") {
    const factorId = String(body.factorId ?? "");
    const code = String(body.code ?? "").trim();
    if (!factorId || code.length < 6) {
      return NextResponse.json(
        { error: "factorId and 6-digit TOTP code are required." },
        { status: 400 }
      );
    }

    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await dispatchNotification({
      userId: session.userId,
      type: "account_activity",
      title: "Two-Factor Authentication Enabled",
      message: "TOTP Two-Factor Authentication is now active on your BRANDORA account.",
    });

    return NextResponse.json({ verified: true });
  }

  if (action === "unenroll") {
    const factorId = String(body.factorId ?? "");
    if (!factorId) {
      return NextResponse.json({ error: "factorId is required." }, { status: 400 });
    }
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ unenrolled: true });
  }

  return NextResponse.json({ error: "Unsupported MFA action." }, { status: 400 });
}
