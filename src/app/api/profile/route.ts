import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { CATEGORIES } from "@/data/catalog";

const ALLOWED_INTERESTS = new Set<string>(CATEGORIES.map((c) => c.id));

export async function GET() {
  const { errorResponse, session } = await requireRole([
    "customer",
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, email, full_name, avatar_url, role, country, preferred_currency, preferred_language, region, interests, preferred_brands, onboarding_completed, notification_preferences, privacy_consent, created_at"
    )
    .eq("id", session.userId)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ profile: data });
}

export async function PATCH(request: Request) {
  const { errorResponse, session } = await requireRole([
    "customer",
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if ("role" in body) {
    return NextResponse.json(
      { error: "Role cannot be modified via profile endpoint." },
      { status: 403 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.fullName === "string") updates.full_name = body.fullName.trim();
  if (typeof body.country === "string" && body.country.trim()) {
    updates.country = body.country.trim();
  }
  if (
    typeof body.preferredCurrency === "string" &&
    body.preferredCurrency.trim().length === 3
  ) {
    updates.preferred_currency = body.preferredCurrency.trim().toUpperCase();
  }
  if (typeof body.preferredLanguage === "string" && body.preferredLanguage.trim()) {
    updates.preferred_language = body.preferredLanguage.trim().toLowerCase();
  }
  if (typeof body.region === "string") updates.region = body.region.trim();
  if (Array.isArray(body.interests)) {
    updates.interests = body.interests.filter(
      (i): i is string => typeof i === "string" && ALLOWED_INTERESTS.has(i)
    );
  }
  if (Array.isArray(body.preferredBrands)) {
    updates.preferred_brands = body.preferredBrands.filter(
      (b): b is string => typeof b === "string" && b.trim().length > 0
    );
  }
  if (typeof body.onboardingCompleted === "boolean") {
    updates.onboarding_completed = body.onboardingCompleted;
  }
  if (
    body.notificationPreferences &&
    typeof body.notificationPreferences === "object"
  ) {
    updates.notification_preferences = body.notificationPreferences;
  }
  if (body.privacyConsent && typeof body.privacyConsent === "object") {
    updates.privacy_consent = body.privacyConsent;
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", session.userId)
    .select(
      "id, email, full_name, avatar_url, role, country, preferred_currency, preferred_language, region, interests, preferred_brands, onboarding_completed, notification_preferences, privacy_consent, created_at"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ profile: data });
}
