import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { parsePagination } from "@/lib/validation/schemas";
import { B2B_OPPORTUNITY_TYPES } from "@/lib/b2b/network";

const VALID_TYPES = new Set<string>(B2B_OPPORTUNITY_TYPES.map((t) => t.value));

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);

  const opportunityType = searchParams.get("opportunityType")?.trim() || "";
  const country = searchParams.get("country")?.trim() || "";
  const q = searchParams.get("q")?.trim() || "";
  const mine = searchParams.get("mine") === "1";

  const supabase = await createSupabaseServerClient();
  const { session } = await getSessionContext();

  if (!supabase) {
    return NextResponse.json({
      opportunities: [],
      total: 0,
      page,
      totalPages: 1,
      source: "unconfigured",
    });
  }

  let query = supabase
    .from("b2b_partnership_opportunities")
    .select("*, business:business_profiles!business_id(id, slug, company_name, country, verification_status, category_slug)", {
      count: "exact",
    });

  if (mine && session) {
    query = query.eq("owner_id", session.userId);
  } else {
    query = query.eq("status", "open");
  }

  if (opportunityType && VALID_TYPES.has(opportunityType)) {
    query = query.eq("opportunity_type", opportunityType);
  }
  if (q) {
    query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
  }

  const { data, count, error } = await query
    .order("is_sponsored", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const filtered = country
    ? (data ?? []).filter((op) =>
        (op.target_countries ?? []).some((c: string) =>
          c.toLowerCase().includes(country.toLowerCase())
        )
      )
    : data ?? [];

  return NextResponse.json({
    opportunities: filtered,
    total: count ?? filtered.length,
    page,
    totalPages: Math.max(1, Math.ceil((count ?? filtered.length) / limit)),
    source: "database",
  });
}

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const businessId = String(body.businessId ?? "");
  const opportunityType = String(body.opportunityType ?? "");
  const title = String(body.title ?? "").trim();
  const description = String(body.description ?? "").trim();
  const targetCountries = Array.isArray(body.targetCountries)
    ? body.targetCountries.map(String).filter(Boolean)
    : String(body.targetCountries ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
  const minOrderRequirement = String(body.minOrderRequirement ?? "").trim();

  if (!businessId || !VALID_TYPES.has(opportunityType) || title.length < 5 || description.length < 15) {
    return NextResponse.json(
      { error: "Valid businessId, opportunityType, title (5+ chars), and description (15+ chars) required." },
      { status: 400 }
    );
  }

  const { data: biz } = await supabase
    .from("business_profiles")
    .select("id")
    .eq("id", businessId)
    .eq("owner_id", session.userId)
    .single();

  if (!biz) {
    return NextResponse.json({ error: "Forbidden: business profile not owned by you." }, { status: 403 });
  }

  const { data: created, error } = await supabase
    .from("b2b_partnership_opportunities")
    .insert({
      business_id: businessId,
      owner_id: session.userId,
      opportunity_type: opportunityType,
      title,
      description,
      target_countries: targetCountries,
      min_order_requirement: minOrderRequirement,
      status: "open",
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ opportunity: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const id = String(body.id ?? "");
  const status = String(body.status ?? "");
  if (!id || !["open", "paused", "closed"].includes(status)) {
    return NextResponse.json({ error: "Valid id and status required." }, { status: 400 });
  }

  const { data: updated, error } = await supabase
    .from("b2b_partnership_opportunities")
    .update({ status })
    .eq("id", id)
    .eq("owner_id", session.userId)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? "Opportunity not found." }, { status: 404 });
  }

  return NextResponse.json({ opportunity: updated });
}
