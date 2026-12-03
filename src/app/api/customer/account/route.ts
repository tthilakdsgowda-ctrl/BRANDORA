import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";

export async function DELETE(request: Request) {
  const { errorResponse, session } = await requireRole([
    "customer",
    "brand_owner",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (body.confirmation !== "DELETE") {
    return NextResponse.json(
      { error: 'Please type "DELETE" to confirm account deletion.' },
      { status: 400 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return NextResponse.json(
      {
        error:
          "Server account deletion requires SUPABASE_SERVICE_ROLE_KEY configured on the server.",
        code: "SERVICE_ROLE_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  // Delete auth user via server-only admin client (cascades to profiles & all user tables)
  const { error: deleteErr } = await adminClient.auth.admin.deleteUser(
    session.userId
  );

  if (deleteErr) {
    return NextResponse.json({ error: deleteErr.message }, { status: 400 });
  }

  await supabase.auth.signOut();

  return NextResponse.json({
    deleted: true,
    message: "Your account and personal data have been permanently deleted.",
  });
}
