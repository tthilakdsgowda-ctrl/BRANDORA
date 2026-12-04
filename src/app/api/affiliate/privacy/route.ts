import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const optedOut = cookieHeader.includes("brandora_aff_optout=1");

  const supabase = await createSupabaseServerClient();
  let privacy = null;
  if (supabase) {
    const { data } = await supabase
      .from("affiliate_privacy_settings")
      .select("*")
      .limit(1)
      .maybeSingle();
    privacy = data ?? null;
  }

  return NextResponse.json({
    optedOut,
    privacySettings: privacy,
  });
}

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const optOut = body.optOut === true;
  const res = NextResponse.json({ optedOut: optOut });
  res.cookies.set("brandora_aff_optout", optOut ? "1" : "0", {
    path: "/",
    httpOnly: false,
    sameSite: "lax",
    maxAge: optOut ? 60 * 60 * 24 * 365 : 0,
  });
  return res;
}
