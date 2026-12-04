import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  STORAGE_BUCKET_RULES,
  validateUploadedFileSignature,
} from "@/lib/validation/schemas";
import { checkPublicRateLimit } from "@/lib/security/trust";

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (!checkPublicRateLimit(`b2b-upload:${session.userId}`, 20, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Upload rate limit exceeded." }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File is required." }, { status: 400 });
  }

  const rules = STORAGE_BUCKET_RULES["b2b-attachments"];
  if (!(rules.mimeTypes as readonly string[]).includes(file.type)) {
    return NextResponse.json(
      { error: `Unsupported file type (${file.type}). Allowed: PDF, PNG, JPEG, WebP.` },
      { status: 400 }
    );
  }
  if (file.size > rules.maxBytes) {
    return NextResponse.json({ error: "Attachment exceeds 10MB limit." }, { status: 400 });
  }

  const buffer = await file.arrayBuffer();
  const sigCheck = validateUploadedFileSignature(buffer, file.type);
  if (!sigCheck.valid) {
    return NextResponse.json(
      { error: sigCheck.reason ?? "Attachment failed binary security check." },
      { status: 400 }
    );
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${session.userId}/${Date.now()}-${safeName}`;

  const { error: uploadErr } = await supabase.storage
    .from("b2b-attachments")
    .upload(path, buffer, { contentType: file.type, upsert: false });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 400 });
  }

  const { data: urlData } = supabase.storage.from("b2b-attachments").getPublicUrl(path);

  return NextResponse.json(
    {
      path,
      name: safeName,
      url: urlData.publicUrl,
    },
    { status: 201 }
  );
}
