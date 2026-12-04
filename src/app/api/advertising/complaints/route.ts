import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { checkPublicRateLimit } from "@/lib/security/trust";

const VALID_CATEGORIES = new Set([
  "billing",
  "moderation",
  "traffic_quality",
  "delivery",
  "policy",
  "other",
]);

export async function GET() {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let query = supabase
    .from("ad_complaints")
    .select("*, campaigns(id, name)")
    .order("created_at", { ascending: false })
    .limit(50);

  if (session.role !== "admin") {
    query = query.eq("advertiser_user_id", session.userId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ complaints: data ?? [] });
}

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (!checkPublicRateLimit(`ad-complaint:${session.userId}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Complaint rate limit reached. Please wait before submitting again." },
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

  const category = VALID_CATEGORIES.has(String(body.category ?? ""))
    ? String(body.category)
    : "other";
  const subject = String(body.subject ?? "").trim();
  const details = String(body.details ?? "").trim();
  const campaignId =
    typeof body.campaignId === "string" && body.campaignId.trim()
      ? body.campaignId.trim()
      : null;

  if (subject.length < 3 || details.length < 5) {
    return NextResponse.json(
      { error: "Subject (min 3 chars) and details (min 5 chars) are required." },
      { status: 400 }
    );
  }

  if (campaignId) {
    const { data: camp } = await supabase
      .from("campaigns")
      .select("id, advertiser_id")
      .eq("id", campaignId)
      .maybeSingle();
    if (!camp || (camp.advertiser_id !== session.userId && session.role !== "admin")) {
      return NextResponse.json(
        { error: "Forbidden: referenced campaign does not belong to you." },
        { status: 403 }
      );
    }
  }

  const { data, error } = await supabase
    .from("ad_complaints")
    .insert({
      advertiser_user_id: session.userId,
      campaign_id: campaignId,
      category,
      subject,
      details,
      status: "open",
    })
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to submit complaint." },
      { status: 400 }
    );
  }

  return NextResponse.json({ complaint: data }, { status: 201 });
}
