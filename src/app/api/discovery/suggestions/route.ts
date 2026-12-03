import { NextResponse } from "next/server";
import { getSearchSuggestions } from "@/lib/discovery/engine";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  const suggestions = getSearchSuggestions(q);

  return NextResponse.json(
    { suggestions },
    {
      headers: {
        "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
      },
    }
  );
}
