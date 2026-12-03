import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CATEGORIES } from "@/data/catalog";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("categories")
      .select("id, slug, name, description")
      .order("sort_order", { ascending: true });
    if (!error && data && data.length > 0) {
      return NextResponse.json({ categories: data, source: "supabase" });
    }
  }

  return NextResponse.json({
    categories: CATEGORIES.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
    })),
    source: "sample_catalog",
  });
}
