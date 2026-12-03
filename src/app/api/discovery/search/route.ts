import { NextResponse } from "next/server";
import {
  executeDiscoverySearch,
  type DiscoverySort,
} from "@/lib/discovery/engine";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sortParam = searchParams.get("sort") ?? "relevance";
    const allowedSorts: DiscoverySort[] = [
      "relevance",
      "price-asc",
      "price-desc",
      "popularity",
      "newest",
    ];
    const sort: DiscoverySort = allowedSorts.includes(sortParam as DiscoverySort)
      ? (sortParam as DiscoverySort)
      : "relevance";

    const minPriceRaw = searchParams.get("minPrice");
    const maxPriceRaw = searchParams.get("maxPrice");
    const minRatingRaw = searchParams.get("minRating");

    const result = await executeDiscoverySearch({
      q: searchParams.get("q") ?? "",
      category: searchParams.get("category") ?? "All",
      country: searchParams.get("country") ?? "All",
      brandId: searchParams.get("brandId") ?? "All",
      availability: searchParams.get("availability") ?? "All",
      minPrice: minPriceRaw ? Number(minPriceRaw) : undefined,
      maxPrice: maxPriceRaw ? Number(maxPriceRaw) : undefined,
      minRating: minRatingRaw ? Number(minRatingRaw) : undefined,
      verifiedOnly: searchParams.get("verifiedOnly") === "true",
      sort,
      page: Number(searchParams.get("page") ?? 1) || 1,
      limit: Number(searchParams.get("limit") ?? 12) || 12,
    });

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, max-age=15, stale-while-revalidate=30",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Discovery search failed.",
      },
      { status: 500 }
    );
  }
}
