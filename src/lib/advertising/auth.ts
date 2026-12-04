import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getSessionContext,
  supabaseNotConfiguredResponse,
  type AuthenticatedContext,
} from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface AdvertiserAccessContext {
  session: AuthenticatedContext;
  supabase: SupabaseClient;
  advertiserAccount: {
    id: string;
    company_name: string;
    status: string;
    country: string;
    brand_id: string | null;
  } | null;
  ownedBrandIds: string[];
}

/**
 * Resolves access for BRANDORA Advertising operations:
 * - Admin: always allowed
 * - Brand Owner: allowed unless their advertiser_account is suspended/restricted
 * - Customer / B2B Partner: allowed ONLY if they hold an 'approved' advertiser_accounts record
 */
export async function requireAdvertiserAccess(): Promise<{
  errorResponse: NextResponse | null;
  context: AdvertiserAccessContext | null;
}> {
  const { configured, session } = await getSessionContext();
  if (!configured) {
    return { errorResponse: supabaseNotConfiguredResponse(), context: null };
  }
  if (!session) {
    return {
      errorResponse: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
      context: null,
    };
  }
  if (session.accountStatus === "suspended") {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden: your account has been suspended." },
        { status: 403 }
      ),
      context: null,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { errorResponse: supabaseNotConfiguredResponse(), context: null };
  }

  const [{ data: advAcc }, { data: brands }] = await Promise.all([
    supabase
      .from("advertiser_accounts")
      .select("id, company_name, status, country, brand_id")
      .eq("user_id", session.userId)
      .maybeSingle(),
    supabase.from("brands").select("id").eq("owner_id", session.userId),
  ]);

  if (advAcc && ["suspended", "restricted"].includes(advAcc.status) && session.role !== "admin") {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Your advertiser account is ${advAcc.status}. Submit a complaint or contact support.`,
        },
        { status: 403 }
      ),
      context: null,
    };
  }

  const hasApprovedAdvertiser = advAcc?.status === "approved";
  const isEligibleRole =
    session.role === "admin" ||
    session.role === "brand_owner" ||
    hasApprovedAdvertiser;

  if (!isEligibleRole) {
    return {
      errorResponse: NextResponse.json(
        {
          error:
            "Forbidden: register and obtain advertiser approval (or own a registered brand) before managing campaigns.",
        },
        { status: 403 }
      ),
      context: null,
    };
  }

  return {
    errorResponse: null,
    context: {
      session,
      supabase,
      advertiserAccount: advAcc ?? null,
      ownedBrandIds: (brands ?? []).map((b) => b.id),
    },
  };
}
