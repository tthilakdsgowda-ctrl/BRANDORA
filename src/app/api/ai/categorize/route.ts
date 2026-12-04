import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  checkAiFeatureAccess,
  recordAiUsageLog,
  sanitizeAiInput,
} from "@/lib/ai/safety";
import { categorizeProductDraft } from "@/lib/ai/engine";

export async function POST(request: Request) {
  const started = Date.now();
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const gate = await checkAiFeatureAccess(admin, "product_categorizer", session.userId, 25);
  if (!gate.allowed) {
    return NextResponse.json({ error: gate.reason }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const titleCheck = sanitizeAiInput(String(body.title ?? ""), 150);
  const descCheck = sanitizeAiInput(String(body.description ?? ""), 600);
  if (!titleCheck.safe || !descCheck.safe) {
    return NextResponse.json(
      { error: "Valid product title and description are required." },
      { status: 400 }
    );
  }

  const suggestion = categorizeProductDraft({
    title: titleCheck.cleaned,
    description: descCheck.cleaned,
    specs: Array.isArray(body.specs) ? body.specs.map(String) : [],
  });

  const { data: savedDraft, error } = await supabase
    .from("ai_generated_drafts")
    .insert({
      draft_type: "product_categorization",
      entity_type: "product",
      entity_id: typeof body.productId === "string" && body.productId ? body.productId : null,
      owner_id: session.userId,
      input_summary: { title: titleCheck.cleaned },
      generated_payload: suggestion,
      review_status: "pending_review",
    })
    .select("*")
    .single();

  await recordAiUsageLog(admin, {
    featureKey: "product_categorizer",
    actorRole: session.role,
    latencyMs: Date.now() - started,
    status: error ? "error" : "success",
    errorCode: error?.message ?? null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json(
    {
      draft: savedDraft,
      suggestion,
      requiresApproval: true,
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const draftId = String(body.draftId ?? "");
  const decision = String(body.decision ?? "");
  if (!draftId || !["approved", "rejected"].includes(decision)) {
    return NextResponse.json(
      { error: "draftId and valid decision required." },
      { status: 400 }
    );
  }

  const { data: draft, error } = await supabase
    .from("ai_generated_drafts")
    .update({
      review_status: decision,
      reviewed_by: session.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", draftId)
    .select("*")
    .single();

  if (error || !draft) {
    return NextResponse.json({ error: error?.message ?? "Draft not found." }, { status: 404 });
  }

  return NextResponse.json({ draft });
}
