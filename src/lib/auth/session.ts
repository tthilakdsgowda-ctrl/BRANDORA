import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type UserRole = "customer" | "brand_owner" | "admin";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  role: UserRole;
  fullName: string;
}

export function supabaseNotConfiguredResponse() {
  return NextResponse.json(
    {
      error:
        "Supabase backend is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.",
      code: "SUPABASE_NOT_CONFIGURED",
    },
    { status: 503 }
  );
}

/**
 * Resolves the current authenticated user AND verifies their role directly
 * from the PostgreSQL profiles table (never from client-supplied headers/body).
 */
export async function getSessionContext(): Promise<{
  configured: boolean;
  session: AuthenticatedContext | null;
}> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { configured: false, session: null };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { configured: true, session: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, email")
    .eq("id", user.id)
    .single();

  const role: UserRole =
    profile?.role === "admin" || profile?.role === "brand_owner"
      ? profile.role
      : "customer";

  return {
    configured: true,
    session: {
      userId: user.id,
      email: profile?.email ?? user.email ?? "",
      role,
      fullName: profile?.full_name ?? "",
    },
  };
}

export async function requireRole(allowedRoles: UserRole[]) {
  const { configured, session } = await getSessionContext();
  if (!configured) {
    return { errorResponse: supabaseNotConfiguredResponse(), session: null };
  }
  if (!session) {
    return {
      errorResponse: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
      session: null,
    };
  }
  if (!allowedRoles.includes(session.role)) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden: insufficient role permissions." },
        { status: 403 }
      ),
      session: null,
    };
  }
  return { errorResponse: null, session };
}
