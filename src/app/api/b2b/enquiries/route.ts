import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { checkPublicRateLimit } from "@/lib/security/trust";
import { dispatchNotification } from "@/lib/brand/serverHelpers";
import { B2B_ENQUIRY_STATUSES } from "@/lib/b2b/network";

const VALID_STATUSES = new Set<string>(B2B_ENQUIRY_STATUSES);

export async function GET() {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { data: myBusinesses } = await supabase
    .from("business_profiles")
    .select("id")
    .eq("owner_id", session.userId);
  const myIds = (myBusinesses ?? []).map((b) => b.id);

  let received: unknown[] = [];
  if (myIds.length > 0) {
    const { data } = await supabase
      .from("wholesale_enquiries")
      .select("*, recipient:business_profiles!recipient_business_id(company_name, slug)")
      .in("recipient_business_id", myIds)
      .order("created_at", { ascending: false })
      .limit(100);
    received = data ?? [];
  }

  const { data: sent } = await supabase
    .from("wholesale_enquiries")
    .select("*, recipient:business_profiles!recipient_business_id(company_name, slug)")
    .eq("sender_user_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(100);

  return NextResponse.json({
    received,
    sent: sent ?? [],
  });
}

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Sign in to submit wholesale enquiries." }, { status: 401 });
  }

  if (!checkPublicRateLimit(`b2b-enq:${session.userId}`, 15, 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Enquiry rate limit exceeded. Please try again later." },
      { status: 429 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const recipientBusinessId = String(body.recipientBusinessId ?? "");
  const productRequirements = String(body.productRequirements ?? "").trim();
  const requiredQuantity = Math.max(1, Number(body.requiredQuantity ?? 0) || 0);
  const targetPriceCents = body.targetPriceDollars
    ? Math.max(0, Math.round(Number(body.targetPriceDollars) * 100))
    : null;
  const currency = String(body.currency ?? "USD").slice(0, 3).toUpperCase();
  const destinationCountry = String(body.destinationCountry ?? "").trim();
  const deliveryRequirements = String(body.deliveryRequirements ?? "").trim();
  const additionalNotes = String(body.additionalNotes ?? "").trim();
  const attachmentUrls = Array.isArray(body.attachmentUrls) ? body.attachmentUrls.slice(0, 5) : [];

  if (!recipientBusinessId || productRequirements.length < 5 || requiredQuantity < 1 || destinationCountry.length < 2) {
    return NextResponse.json(
      { error: "recipientBusinessId, productRequirements, requiredQuantity, and destinationCountry are required." },
      { status: 400 }
    );
  }

  const { data: recipientBiz } = await admin
    .from("business_profiles")
    .select("id, owner_id, company_name, enquiries_count")
    .eq("id", recipientBusinessId)
    .eq("approval_status", "approved")
    .single();

  if (!recipientBiz) {
    return NextResponse.json({ error: "Target approved business not found." }, { status: 404 });
  }
  if (recipientBiz.owner_id === session.userId) {
    return NextResponse.json(
      { error: "Cannot send a wholesale enquiry to your own business." },
      { status: 400 }
    );
  }

  const { data: senderBiz } = await supabase
    .from("business_profiles")
    .select("id")
    .eq("owner_id", session.userId)
    .limit(1)
    .maybeSingle();

  const { data: enquiry, error } = await supabase
    .from("wholesale_enquiries")
    .insert({
      sender_user_id: session.userId,
      sender_business_id: senderBiz?.id ?? null,
      recipient_business_id: recipientBusinessId,
      product_requirements: productRequirements,
      required_quantity: requiredQuantity,
      target_price_cents: targetPriceCents,
      currency,
      destination_country: destinationCountry,
      delivery_requirements: deliveryRequirements,
      additional_notes: additionalNotes,
      attachment_urls: attachmentUrls,
      status: "new",
    })
    .select("*")
    .single();

  if (error || !enquiry) {
    return NextResponse.json({ error: error?.message ?? "Failed to create enquiry." }, { status: 400 });
  }

  // Increment enquiry counter and notify recipient business owner
  await admin
    .from("business_profiles")
    .update({ enquiries_count: (recipientBiz.enquiries_count ?? 0) + 1 })
    .eq("id", recipientBiz.id);

  await dispatchNotification({
    userId: recipientBiz.owner_id,
    type: "b2b_enquiry",
    title: `New Wholesale Enquiry for "${recipientBiz.company_name}"`,
    message: `Quantity ${requiredQuantity} to ${destinationCountry}: ${productRequirements.slice(0, 120)}`,
  });

  // Ensure linked conversation exists so B2B chat flows immediately
  const { data: existingConv } = await admin
    .from("business_conversations")
    .select("id")
    .or(
      `and(participant_one_id.eq.${session.userId},participant_two_id.eq.${recipientBiz.owner_id}),and(participant_one_id.eq.${recipientBiz.owner_id},participant_two_id.eq.${session.userId})`
    )
    .limit(1)
    .maybeSingle();

  if (!existingConv) {
    await admin.from("business_conversations").insert({
      participant_one_id: session.userId,
      participant_two_id: recipientBiz.owner_id,
      business_one_id: senderBiz?.id ?? null,
      business_two_id: recipientBiz.id,
      enquiry_id: enquiry.id,
    });
  }

  return NextResponse.json({ enquiry }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const enquiryId = String(body.enquiryId ?? "");
  const status = String(body.status ?? "");
  if (!enquiryId || !VALID_STATUSES.has(status)) {
    return NextResponse.json({ error: "Valid enquiryId and status required." }, { status: 400 });
  }

  const { data: existing } = await admin
    .from("wholesale_enquiries")
    .select("*, recipient:business_profiles!recipient_business_id(owner_id, company_name)")
    .eq("id", enquiryId)
    .single();

  if (!existing) {
    return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
  }

  const recRel = Array.isArray(existing.recipient) ? existing.recipient[0] : existing.recipient;
  const recipientOwnerId = (recRel as { owner_id?: string } | null)?.owner_id;
  const isParticipant =
    existing.sender_user_id === session.userId || recipientOwnerId === session.userId;

  if (!isParticipant && session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { data: updated, error } = await supabase
    .from("wholesale_enquiries")
    .update({ status })
    .eq("id", enquiryId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const notifyUser =
    session.userId === existing.sender_user_id ? recipientOwnerId : existing.sender_user_id;
  if (notifyUser) {
    await dispatchNotification({
      userId: notifyUser,
      type: "b2b_enquiry_status",
      title: `Wholesale Enquiry updated to "${status}"`,
      message: `Enquiry regarding "${existing.product_requirements.slice(0, 80)}" is now ${status}.`,
    });
  }

  return NextResponse.json({ enquiry: updated });
}
