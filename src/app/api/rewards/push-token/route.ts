import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole(["customer", "brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const expoPushToken = String(body.expoPushToken ?? "").trim();
  const platform = String(body.platform ?? "expo");

  if (!/^Expo(?:nent)?PushToken\[.+\]$/.test(expoPushToken)) {
    return NextResponse.json(
      { error: "Valid Expo push token format required (ExponentPushToken[...])." },
      { status: 400 }
    );
  }
  if (!["ios", "android", "expo"].includes(platform)) {
    return NextResponse.json({ error: "Invalid platform." }, { status: 400 });
  }

  const { data: saved, error } = await supabase
    .from("push_device_tokens")
    .upsert(
      {
        user_id: session.userId,
        expo_push_token: expoPushToken,
        platform,
        is_active: true,
      },
      { onConflict: "expo_push_token" }
    )
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ token: saved }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { errorResponse, session } = await requireRole(["customer", "brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const expoPushToken = searchParams.get("expoPushToken")?.trim();
  if (!expoPushToken) {
    return NextResponse.json({ error: "expoPushToken query param required." }, { status: 400 });
  }

  const { error } = await supabase
    .from("push_device_tokens")
    .update({ is_active: false })
    .eq("user_id", session.userId)
    .eq("expo_push_token", expoPushToken);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ deactivated: true });
}
