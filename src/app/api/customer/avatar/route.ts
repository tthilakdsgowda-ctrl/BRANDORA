import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { validateUploadedFileSignature } from "@/lib/validation/schemas";

const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024; // 2MB

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole([
    "customer",
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Avatar image file is required." }, { status: 400 });
  }
  if (!ALLOWED_MIME.includes(file.type)) {
    return NextResponse.json(
      { error: "Unsupported image type. Use PNG, JPEG, or WebP." },
      { status: 400 }
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Avatar exceeds 2MB size limit." },
      { status: 400 }
    );
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${session.userId}/${Date.now()}-${safeName}`;
  const buffer = await file.arrayBuffer();

  const sigCheck = validateUploadedFileSignature(buffer, file.type);
  if (!sigCheck.valid) {
    return NextResponse.json(
      { error: sigCheck.reason ?? "Avatar binary content failed signature check." },
      { status: 400 }
    );
  }

  const { error: uploadErr } = await supabase.storage
    .from("avatars")
    .upload(path, buffer, { contentType: file.type, upsert: true });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 400 });
  }

  const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
  const avatarUrl = urlData.publicUrl;

  const { error: updateErr } = await supabase
    .from("profiles")
    .update({ avatar_url: avatarUrl })
    .eq("id", session.userId);

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 400 });
  }

  return NextResponse.json({ avatarUrl }, { status: 201 });
}
