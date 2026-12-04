import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import { buildUnsubscribeUrl } from "@/lib/growth/core";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("content.manage");
  if (errorResponse || !supabase) return errorResponse!;

  const [{ data: templates }, { data: dispatches }, { count: activeSubs }, { count: unsubCount }] =
    await Promise.all([
      supabase.from("email_templates").select("*").order("template_key"),
      supabase
        .from("email_dispatches")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("newsletter_subscribers")
        .select("id", { count: "exact", head: true })
        .is("unsubscribed_at", null),
      supabase
        .from("newsletter_subscribers")
        .select("id", { count: "exact", head: true })
        .not("unsubscribed_at", "is", null),
    ]);

  return NextResponse.json({
    templates: templates ?? [],
    dispatches: dispatches ?? [],
    subscriberStats: {
      activeConsented: activeSubs ?? 0,
      unsubscribed: unsubCount ?? 0,
    },
  });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Public one-click unsubscribe via token
  if (body.action === "unsubscribe") {
    const token = String(body.token ?? "").trim();
    if (!token || token.length < 12) {
      return NextResponse.json({ error: "Valid unsubscribe token required." }, { status: 400 });
    }
    const admin = createSupabaseAdminClient();
    if (!admin) return supabaseNotConfiguredResponse();

    const { data: sub, error } = await admin
      .from("newsletter_subscribers")
      .update({
        unsubscribed_at: new Date().toISOString(),
        consent_granted: false,
      })
      .eq("unsubscribe_token", token)
      .select("id, email, unsubscribed_at")
      .maybeSingle();

    if (error || !sub) {
      return NextResponse.json(
        { error: "Subscription record not found or already removed." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      unsubscribed: true,
      message: "You have been unsubscribed from BRANDORA marketing emails.",
    });
  }

  // Admin consented newsletter/template campaign queue
  const { errorResponse, session, supabase } = await requireAdminPermission("content.manage");
  if (errorResponse || !session || !supabase) return errorResponse!;

  const templateKey = String(body.templateKey ?? "customer_newsletter");
  const { data: tpl } = await supabase
    .from("email_templates")
    .select("*")
    .eq("template_key", templateKey)
    .maybeSingle();

  if (!tpl) {
    return NextResponse.json({ error: "Email template not found." }, { status: 404 });
  }

  const { data: subscribers } = await supabase
    .from("newsletter_subscribers")
    .select("email, unsubscribe_token, consent_granted, unsubscribed_at")
    .eq("consent_granted", true)
    .is("unsubscribed_at", null)
    .limit(500);

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || new URL(request.url).origin;

  const inserts = (subscribers ?? []).map((sub) => ({
    template_key: tpl.template_key,
    recipient_email: sub.email,
    category: tpl.category,
    status: "queued" as const,
    metadata: {
      subject: tpl.subject,
      unsubscribeUrl: buildUnsubscribeUrl(siteUrl, sub.unsubscribe_token),
    },
    triggered_by: session.userId,
  }));

  if (inserts.length > 0) {
    const { error } = await supabase.from("email_dispatches").insert(inserts);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "email_campaign.queue",
    entityType: "email_template",
    entityId: templateKey,
    newValue: { recipientCount: inserts.length },
  });

  return NextResponse.json({
    queuedCount: inserts.length,
    note: "Queued consented dispatches with per-recipient unsubscribe URLs. Connect your transactional ESP (Resend/Postmark/SES) worker to deliver queued rows.",
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission("content.manage");
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const templateKey = String(body.templateKey ?? "");
  const subject = String(body.subject ?? "").trim();
  const bodyMarkdown = String(body.bodyMarkdown ?? "").trim();

  if (!templateKey || subject.length < 3 || bodyMarkdown.length < 10) {
    return NextResponse.json(
      { error: "templateKey, subject, and bodyMarkdown are required." },
      { status: 400 }
    );
  }

  const { data: updated, error } = await supabase
    .from("email_templates")
    .update({
      subject,
      body_markdown: bodyMarkdown,
      updated_by: session.userId,
    })
    .eq("template_key", templateKey)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "email_template.update",
    entityType: "email_template",
    entityId: templateKey,
  });

  return NextResponse.json({ template: updated });
}
