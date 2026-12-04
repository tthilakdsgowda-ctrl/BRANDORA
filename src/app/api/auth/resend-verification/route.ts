import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { isValidEmail } from "@/lib/validation/schemas";
import { checkPublicRateLimit } from "@/lib/security/trust";

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!checkPublicRateLimit(`resend:${ip}`, 5, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many verification resend attempts. Please wait 10 minutes." },
      { status: 429 }
    );
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim();
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Valid email is required." }, { status: 400 });
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin;

  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: {
      emailRedirectTo: `${siteUrl}/auth/callback`,
    },
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    success: true,
    message: "Verification email resent. Please check your inbox.",
  });
}
