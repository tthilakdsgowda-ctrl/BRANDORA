import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import { LEGAL_DOCUMENT_TEMPLATES, type LegalDocKey } from "@/lib/security/trust";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const key = searchParams.get("key") as LegalDocKey | null;

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (key) {
      const doc = LEGAL_DOCUMENT_TEMPLATES.find((d) => d.doc_key === key);
      if (!doc) {
        return NextResponse.json({ error: "Document not found." }, { status: 404 });
      }
      return NextResponse.json({ document: doc, versions: [], source: "template" });
    }
    return NextResponse.json({
      documents: LEGAL_DOCUMENT_TEMPLATES,
      source: "template",
    });
  }

  if (key) {
    const { data: doc } = await supabase
      .from("legal_documents")
      .select("*")
      .eq("doc_key", key)
      .maybeSingle();

    const fallback = LEGAL_DOCUMENT_TEMPLATES.find((d) => d.doc_key === key);
    if (!doc && !fallback) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    const { data: versions } = doc
      ? await supabase
          .from("legal_document_versions")
          .select("id, version, review_status, change_note, created_at")
          .eq("document_id", doc.id)
          .order("created_at", { ascending: false })
          .limit(20)
      : { data: [] };

    return NextResponse.json({
      document: doc ?? fallback,
      versions: versions ?? [],
      source: doc ? "database" : "template",
    });
  }

  const { data: docs } = await supabase
    .from("legal_documents")
    .select("*")
    .order("title", { ascending: true });

  return NextResponse.json({
    documents: docs && docs.length > 0 ? docs : LEGAL_DOCUMENT_TEMPLATES,
    source: docs && docs.length > 0 ? "database" : "template",
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "content.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const docKey = String(body.docKey ?? "").trim();
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const summary = typeof body.summary === "string" ? body.summary.trim() : undefined;
  const content = typeof body.content === "string" ? body.content.trim() : undefined;
  const nextVersion = typeof body.version === "string" ? body.version.trim() : undefined;
  const reviewStatus = typeof body.reviewStatus === "string" ? body.reviewStatus : undefined;
  const changeNote = typeof body.changeNote === "string" ? body.changeNote.trim() : "Admin edit";
  const counselNote =
    typeof body.counselNote === "string" ? body.counselNote.trim() : undefined;

  if (!docKey) {
    return NextResponse.json({ error: "docKey is required." }, { status: 400 });
  }

  if (
    reviewStatus === "counsel_reviewed_approved" &&
    body.counselReviewed !== true
  ) {
    return NextResponse.json(
      {
        error:
          "Cannot mark a legal document counsel-approved without explicit counselReviewed=true confirmation.",
      },
      { status: 400 }
    );
  }

  const { data: before } = await supabase
    .from("legal_documents")
    .select("*")
    .eq("doc_key", docKey)
    .single();

  if (!before) {
    return NextResponse.json({ error: "Legal document not found." }, { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  if (admin) {
    await admin.from("legal_document_versions").insert({
      document_id: before.id,
      doc_key: before.doc_key,
      version: before.version,
      content: before.content,
      review_status: before.review_status,
      change_note: changeNote,
      edited_by: session.userId,
    });
  }

  const updates: Record<string, unknown> = {
    updated_by: session.userId,
    published_at: new Date().toISOString(),
  };
  if (title) updates.title = title;
  if (summary !== undefined) updates.summary = summary;
  if (content !== undefined) updates.content = content;
  if (nextVersion) updates.version = nextVersion;
  if (reviewStatus) updates.review_status = reviewStatus;
  if (counselNote !== undefined) updates.reviewed_by_counsel_note = counselNote;

  const { data: updated, error } = await supabase
    .from("legal_documents")
    .update(updates)
    .eq("doc_key", docKey)
    .select()
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Legal document update failed." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "legal_document.updated",
    entityType: "legal_document",
    entityId: updated.id,
    previousValue: { version: before.version, review_status: before.review_status },
    newValue: { version: updated.version, review_status: updated.review_status },
    reason: changeNote,
  });

  return NextResponse.json({ document: updated });
}
