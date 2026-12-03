import { NextResponse } from "next/server";
import { BRANDS, PRODUCTS } from "@/data/catalog";
import {
  computeBrandDiscoveryScore,
  computeProductDiscoveryScore,
} from "@/lib/discovery/engine";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const queryInterests = (searchParams.get("interests") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  let interests = queryInterests;
  let personalizationEnabled = true;

  const { configured, session } = await getSessionContext();
  if (configured && session && interests.length === 0) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("interests, privacy_consent")
        .eq("id", session.userId)
        .single();

      const consent = profile?.privacy_consent as {
        personalization?: boolean;
      } | null;
      if (consent && consent.personalization === false) {
        personalizationEnabled = false;
      } else if (Array.isArray(profile?.interests)) {
        interests = profile.interests;
      }
    }
  }

  if (!personalizationEnabled) {
    return NextResponse.json({
      personalized: false,
      interests: [],
      brands: [],
      products: [],
      message: "Personalized recommendations are paused in your privacy settings.",
    });
  }

  const interestSet = new Set(interests);

  const recommendedBrands = (
    interestSet.size > 0
      ? BRANDS.filter((b) => interestSet.has(b.category))
      : BRANDS
  )
    .sort((a, b) => computeBrandDiscoveryScore(b) - computeBrandDiscoveryScore(a))
    .slice(0, 4);

  const recommendedProducts = (
    interestSet.size > 0
      ? PRODUCTS.filter((p) => interestSet.has(p.category))
      : PRODUCTS
  )
    .sort(
      (a, b) =>
        computeProductDiscoveryScore(b) - computeProductDiscoveryScore(a)
    )
    .slice(0, 4);

  return NextResponse.json({
    personalized: interestSet.size > 0,
    interests,
    brands: recommendedBrands,
    products: recommendedProducts,
  });
}
