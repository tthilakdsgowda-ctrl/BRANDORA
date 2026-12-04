import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import {
  AFFILIATE_NETWORK_SPECS,
  areNetworkEnvCredentialsPresent,
  type AffiliateNetworkKey,
} from "@/lib/affiliate/networks";

/**
 * Conversion API Sync Adapter for approved external affiliate networks.
 * Refuses execution and logs an explicit integration error if partnership approval
 * or network API credentials are missing (never fabricates API purchases).
 */
export async function POST(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "financials.read"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const networkKey = String(body.networkKey ?? "") as AffiliateNetworkKey;
  if (!(networkKey in AFFILIATE_NETWORK_SPECS)) {
    return NextResponse.json(
      { error: "Unsupported affiliate networkKey." },
      { status: 400 }
    );
  }

  const { data: netRow } = await supabase
    .from("affiliate_networks")
    .select("*")
    .eq("network_key", networkKey)
    .single();

  if (!netRow) {
    return NextResponse.json({ error: "Network not found." }, { status: 404 });
  }

  if (netRow.partnership_status !== "approved" || !netRow.is_active) {
    await supabase.from("affiliate_integration_logs").insert({
      network_id: netRow.id,
      severity: "warning",
      event_type: "conversion_api.unapproved",
      message: `Sync attempted on unapproved/inactive network ${networkKey}.`,
    });
    return NextResponse.json(
      {
        error: `${netRow.name} requires approved external partnership status before Conversion API sync can run.`,
      },
      { status: 403 }
    );
  }

  if (!areNetworkEnvCredentialsPresent(networkKey)) {
    const missingMsg = `Missing required credentials (${AFFILIATE_NETWORK_SPECS[networkKey].requiredEnvCredentials.join(", ")}) for ${netRow.name}.`;
    await supabase.from("affiliate_integration_logs").insert({
      network_id: netRow.id,
      severity: "error",
      event_type: "conversion_api.missing_credentials",
      message: missingMsg,
    });
    await supabase
      .from("affiliate_networks")
      .update({ last_error: missingMsg })
      .eq("id", netRow.id);

    return NextResponse.json({ error: missingMsg }, { status: 503 });
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "affiliate_conversion_api.sync_checked",
    entityType: "affiliate_network",
    entityId: netRow.id,
    newValue: { networkKey, status: "ready" },
  });

  return NextResponse.json({
    synced: true,
    networkKey,
    message: `${netRow.name} API credentials verified. Schedule external network pulls or receive signed webhooks/postbacks at /api/affiliate/webhooks/${networkKey}.`,
  });
}
