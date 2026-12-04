import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  checkAiFeatureAccess,
  recordAiUsageLog,
  sanitizeAiInput,
} from "@/lib/ai/safety";
import { generateBrandWritingDraft } from "@/lib/ai/engine";

export async function GET() {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { data } = await supabase
    .from("ai_generated_drafts")
    .select("*")
    .eq("owner_id", session.userId)
    .eq("draft_type", "brand_writing")
    .order("created_at", { ascending: false })
    .limit(20);

  return NextResponse.json({ drafts: data ?? [] });
}

export async function POST(request: Request) {
  const started = Date.now();
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const gate = await checkAiFeatureAccess(admin, "brand_writer", session.userId, 15);
  if (!gate.allowed) {
    return NextResponse.json(
      { error: gate.reason ?? "Brand writing assistant disabled." },
      { status: gate.reason?.includes("disabled") ? 503 : 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const nameCheck = sanitizeAiInput(String(body.brandName ?? ""), 120);
  const countryCheck = sanitizeAiInput(String(body.country ?? ""), 80);
  const categoryCheck = sanitizeAiInput(String(body.category ?? ""), 80);
  if (!nameCheck.safe || !countryCheck.safe || !categoryCheck.safe) {
    return NextResponse.json(
      { error: "Valid brandName, country, and category are required." },
      { status: 400 }
    );
  }

  const draft = await generateBrandWritingDraft({
    brandName: nameCheck.cleaned,
    country: countryCheck.cleaned,
    category: categoryCheck.cleaned,
    tagline: sanitizeAiInput(String(body.tagline ?? "Official store"), 140).cleaned,
    facts: sanitizeAiInput(String(body.facts ?? ""), 350).cleaned,
  });

  const costMicros = (draft.promptTokens + draft.completionTokens) * 2;

  const { data: savedDraft, error } = await supabase
    .from("ai_generated_drafts")
    .insert({
      draft_type: "brand_writing",
      entity_type: "brand",
      entity_id: typeof body.brandId === "string" && body.brandId ? body.brandId : null,
      owner_id: session.userId,
      input_summary: {
        brandName: nameCheck.cleaned,
        country: countryCheck.cleaned,
        category: categoryCheck.cleaned,
      },
      generated_payload: draft.payload,
      review_status: "pending_review",
    })
    .select("*")
    .single();

  await recordAiUsageLog(admin, {
    featureKey: "brand_writer",
    actorRole: session.role,
    provider: draft.provider,
    model: draft.model,
    promptTokens: draft.promptTokens,
    completionTokens: draft.completionTokens,
    estimatedCostMicros: costMicros,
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
      requiresHumanReview: true,
      note: "Review and approve generated copy before applying to your public brand profile.",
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
      { error: "draftId and valid decision ('approved'|'rejected') required." },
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
    .eq("owner_id", session.userId)
    .select("*")
    .single();

  if (error || !draft) {
    return NextResponse.json({ error: error?.message ?? "Draft not found." }, { status: 404 });
  }

  // Optionally apply approved brandDescription directly to brand record owned by user
  if (decision === "approved" && draft.entity_id && body.applyToBrand === true) {
    const payload = draft.generated_payload as { brandDescription?: string; brandIntro?: string };
    await supabase
      .from("brands")
      .update({
        description: payload.brandDescription ?? undefined,
        tagline: payload.brandIntro ? payload.brandIntro.slice(0, 140) : undefined,
      })
      .eq("id", draft.entity_id)
      .eq("owner_id", session.userId);
  }

  return NextResponse.json({ draft });
}
