import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  STORAGE_BUCKET_RULES,
  validateUploadedFileSignature,
  type AllowedBucket,
} from "@/lib/validation/schemas";

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (session.accountStatus === "suspended") {
    return NextResponse.json(
      { error: "Forbidden: your account has been suspended." },
      { status: 403 }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const formData = await request.formData();
  const file = formData.get("file");
  const bucket = String(formData.get("bucket") ?? "") as AllowedBucket;
  const brandId = String(formData.get("brandId") ?? "").trim();
  const advertiserScope = formData.get("advertiserScope") === "true";

  if (!(bucket in STORAGE_BUCKET_RULES)) {
    return NextResponse.json({ error: "Invalid storage bucket." }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File is required." }, { status: 400 });
  }

  let prefix = "";
  if (brandId) {
    const { data: brand } = await supabase
      .from("brands")
      .select("id, owner_id")
      .eq("id", brandId)
      .single();

    if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
      return NextResponse.json(
        { error: "Forbidden: cannot upload assets for another brand." },
        { status: 403 }
      );
    }
    prefix = brandId;
  } else if (
    advertiserScope &&
    ["ad-creatives", "brand-logos", "verification-evidence"].includes(bucket)
  ) {
    prefix = `advertisers/${session.userId}`;
  } else {
    return NextResponse.json(
      { error: "brandId or valid advertiserScope is required for scoped storage upload." },
      { status: 400 }
    );
  }

  const rules = STORAGE_BUCKET_RULES[bucket];
  if (!(rules.mimeTypes as readonly string[]).includes(file.type)) {
    return NextResponse.json(
      {
        error: `Unsupported file type (${file.type}). Allowed: ${rules.mimeTypes.join(", ")}`,
      },
      { status: 400 }
    );
  }
  if (file.size > rules.maxBytes) {
    return NextResponse.json(
      {
        error: `File exceeds ${Math.round(rules.maxBytes / (1024 * 1024))}MB limit.`,
      },
      { status: 400 }
    );
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${prefix}/${Date.now()}-${safeName}`;
  const buffer = await file.arrayBuffer();

  const sigCheck = validateUploadedFileSignature(buffer, file.type);
  if (!sigCheck.valid) {
    return NextResponse.json(
      { error: sigCheck.reason ?? "Uploaded file content failed security validation." },
      { status: 400 }
    );
  }

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 400 });
  }

  if (bucket === "verification-evidence") {
    return NextResponse.json(
      {
        bucket,
        storagePath,
        publicUrl: null,
      },
      { status: 201 }
    );
  }

  const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(storagePath);

  return NextResponse.json(
    {
      bucket,
      storagePath,
      publicUrl: urlData.publicUrl,
    },
    { status: 201 }
  );
}
