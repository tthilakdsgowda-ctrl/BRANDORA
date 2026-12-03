import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${siteUrl}/auth/callback?next=/dashboard/customer`,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });

  if (error || !data?.url) {
    return NextResponse.json(
      { error: error?.message ?? "Google OAuth initialization failed." },
      { status: 400 }
    );
  }

  return NextResponse.json({ url: data.url });
}
