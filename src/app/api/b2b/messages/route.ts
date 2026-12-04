import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { checkPublicRateLimit } from "@/lib/security/trust";
import { dispatchNotification } from "@/lib/brand/serverHelpers";

export async function GET(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get("conversationId")?.trim();

  const { data: conversations, error } = await supabase
    .from("business_conversations")
    .select(
      "*, biz1:business_profiles!business_one_id(company_name, slug), biz2:business_profiles!business_two_id(company_name, slug)"
    )
    .or(`participant_one_id.eq.${session.userId},participant_two_id.eq.${session.userId}`)
    .order("last_message_at", { ascending: false })
    .limit(50);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  let messages: unknown[] = [];
  if (conversationId) {
    const allowed = (conversations ?? []).some((c) => c.id === conversationId);
    if (!allowed) {
      return NextResponse.json(
        { error: "Forbidden: you are not a participant in this conversation." },
        { status: 403 }
      );
    }

    const { data: msgs } = await supabase
      .from("business_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true })
      .limit(200);
    messages = msgs ?? [];
  }

  return NextResponse.json({
    conversations: conversations ?? [],
    messages,
  });
}

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (!checkPublicRateLimit(`b2b-msg:${session.userId}`, 40, 60 * 1000)) {
    return NextResponse.json(
      { error: "Message rate limit reached. Slow down briefly." },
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

  const messageText = String(body.body ?? "").trim();
  const attachmentUrl = body.attachmentUrl ? String(body.attachmentUrl).trim() : null;
  const attachmentName = body.attachmentName ? String(body.attachmentName).trim() : null;
  let conversationId = String(body.conversationId ?? "").trim();
  const recipientBusinessId = String(body.recipientBusinessId ?? "").trim();

  if (!messageText) {
    return NextResponse.json({ error: "Message body cannot be empty." }, { status: 400 });
  }

  if (!conversationId && recipientBusinessId) {
    const { data: targetBiz } = await admin
      .from("business_profiles")
      .select("id, owner_id")
      .eq("id", recipientBusinessId)
      .eq("approval_status", "approved")
      .single();

    if (!targetBiz || targetBiz.owner_id === session.userId) {
      return NextResponse.json(
        { error: "Invalid recipient business." },
        { status: 400 }
      );
    }

    const { data: existingConv } = await admin
      .from("business_conversations")
      .select("id")
      .or(
        `and(participant_one_id.eq.${session.userId},participant_two_id.eq.${targetBiz.owner_id}),and(participant_one_id.eq.${targetBiz.owner_id},participant_two_id.eq.${session.userId})`
      )
      .limit(1)
      .maybeSingle();

    if (existingConv) {
      conversationId = existingConv.id;
    } else {
      const { data: senderBiz } = await supabase
        .from("business_profiles")
        .select("id")
        .eq("owner_id", session.userId)
        .limit(1)
        .maybeSingle();

      const { data: createdConv, error: cErr } = await admin
        .from("business_conversations")
        .insert({
          participant_one_id: session.userId,
          participant_two_id: targetBiz.owner_id,
          business_one_id: senderBiz?.id ?? null,
          business_two_id: targetBiz.id,
        })
        .select("id")
        .single();

      if (cErr || !createdConv) {
        return NextResponse.json({ error: cErr?.message ?? "Unable to create thread." }, { status: 400 });
      }
      conversationId = createdConv.id;
    }
  }

  if (!conversationId) {
    return NextResponse.json(
      { error: "conversationId or recipientBusinessId is required." },
      { status: 400 }
    );
  }

  const { data: conv } = await supabase
    .from("business_conversations")
    .select("*")
    .eq("id", conversationId)
    .single();

  if (
    !conv ||
    (conv.participant_one_id !== session.userId && conv.participant_two_id !== session.userId)
  ) {
    return NextResponse.json({ error: "Forbidden: not a conversation participant." }, { status: 403 });
  }

  if (conv.is_blocked) {
    return NextResponse.json(
      { error: "Conversation is blocked by one of the participants." },
      { status: 403 }
    );
  }

  const { data: msg, error } = await supabase
    .from("business_messages")
    .insert({
      conversation_id: conversationId,
      sender_id: session.userId,
      body: messageText.slice(0, 4000),
      attachment_url: attachmentUrl,
      attachment_name: attachmentName,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await admin
    .from("business_conversations")
    .update({ last_message_at: new Date().toISOString() })
    .eq("id", conversationId);

  const otherUserId =
    conv.participant_one_id === session.userId
      ? conv.participant_two_id
      : conv.participant_one_id;

  await dispatchNotification({
    userId: otherUserId,
    type: "b2b_message",
    title: "New B2B Message Received",
    message: messageText.slice(0, 140),
  });

  return NextResponse.json({ message: msg, conversationId }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action = String(body.action ?? "");
  const conversationId = String(body.conversationId ?? "");

  if (action === "report") {
    const reportedBusinessId = String(body.reportedBusinessId ?? "");
    const reason = String(body.reason ?? "").trim();
    if (!reportedBusinessId || reason.length < 5) {
      return NextResponse.json(
        { error: "reportedBusinessId and reason (min 5 chars) required." },
        { status: 400 }
      );
    }

    const { data: report, error } = await supabase
      .from("business_reports")
      .insert({
        reporter_id: session.userId,
        reported_business_id: reportedBusinessId,
        conversation_id: conversationId || null,
        reason,
        details: String(body.details ?? "").trim(),
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ report }, { status: 201 });
  }

  if (!conversationId || !["block", "unblock"].includes(action)) {
    return NextResponse.json({ error: "Unsupported conversation action." }, { status: 400 });
  }

  const { data: conv } = await supabase
    .from("business_conversations")
    .select("*")
    .eq("id", conversationId)
    .single();

  if (
    !conv ||
    (conv.participant_one_id !== session.userId && conv.participant_two_id !== session.userId)
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const isBlocking = action === "block";
  const { data: updated, error } = await supabase
    .from("business_conversations")
    .update({
      is_blocked: isBlocking,
      blocked_by: isBlocking ? session.userId : null,
    })
    .eq("id", conversationId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ conversation: updated });
}
