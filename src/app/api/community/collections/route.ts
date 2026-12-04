import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { data: collections } = await supabase
    .from("collections")
    .select("id, name, description, share_slug, user_id, created_at, collection_items(id)")
    .eq("is_public", true)
    .order("created_at", { ascending: false })
    .limit(24);

  return NextResponse.json({ collections: collections ?? [] });
}

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const collectionId = String(body.collectionId ?? "");
  const action = String(body.action ?? "follow");
  if (!collectionId) return NextResponse.json({ error: "collectionId required." }, { status: 400 });

  if (action === "unfollow") {
    await supabase
      .from("collection_followers")
      .delete()
      .eq("collection_id", collectionId)
      .eq("user_id", session.userId);
    return NextResponse.json({ following: false });
  }

  const { error } = await supabase
    .from("collection_followers")
    .insert({ collection_id: collectionId, user_id: session.userId });

  if (error && error.code !== "23505") {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ following: true }, { status: 201 });
}
