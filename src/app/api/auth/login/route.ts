import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { isValidEmail } from "@/lib/validation/schemas";
import { dispatchNotification } from "@/lib/brand/serverHelpers";

function computeDeviceFingerprint(request: Request): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const ua = request.headers.get("user-agent") ?? "unknown";
  return createHash("sha256").update(`${ip}:${ua}`).digest("hex").slice(0, 32);
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim();
  const password = String(body.password ?? "");

  if (!isValidEmail(email) || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return NextResponse.json(
      { error: error?.message ?? "Invalid credentials." },
      { status: 401 }
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, admin_role, account_status, full_name")
    .eq("id", data.user.id)
    .single();

  if (profile?.account_status === "suspended" || profile?.account_status === "deleted") {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: "This account is suspended or deactivated." },
      { status: 403 }
    );
  }

  // Detect new/unfamiliar device login and alert user cleanly
  const admin = createSupabaseAdminClient();
  if (admin) {
    try {
      const fingerprint = computeDeviceFingerprint(request);
      const { data: priorEvents } = await admin
        .from("security_login_events")
        .select("device_fingerprint")
        .eq("user_id", data.user.id)
        .limit(20);

      const knownList = priorEvents ?? [];
      const isNewDevice =
        knownList.length > 0 &&
        !knownList.some((e) => e.device_fingerprint === fingerprint);

      await admin.from("security_login_events").insert({
        user_id: data.user.id,
        device_fingerprint: fingerprint,
        is_suspicious: isNewDevice,
      });

      if (isNewDevice) {
        await dispatchNotification({
          userId: data.user.id,
          type: "account_activity",
          title: "New device sign-in detected",
          message:
            "A sign-in occurred from a new browser or device. If this wasn't you, update your password and enable 2FA immediately.",
          linkUrl:
            profile?.role === "admin"
              ? "/dashboard/admin"
              : "/dashboard/customer",
        });
      }
    } catch {
      // Non-blocking anomaly telemetry
    }
  }

  return NextResponse.json({
    user: {
      id: data.user.id,
      email: data.user.email,
      role: profile?.role ?? "customer",
      adminRole: profile?.admin_role ?? null,
      fullName: profile?.full_name ?? "",
    },
  });
}
