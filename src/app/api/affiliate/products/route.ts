import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isValidAdDestinationUrl } from "@/lib/advertising/config";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import { generateTrackingCode } from "@/lib/affiliate/networks";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const adminMode = searchParams.get("admin") === "true";

  if (adminMode) {
    const { errorResponse, supabase } = await requireAdminPermission("products.read");
    if (errorResponse || !supabase) return errorResponse!;

    const { data, error } = await supabase
      .from("affiliate_products")
      .select(
        "*, affiliate_merchants(id, name, domain, country, website_url, is_approved), affiliate_networks(id, name, network_key, partnership_status, is_active), affiliate_links(id, tracking_code, country_code, is_active, expires_at, link_health_status, http_status, last_checked_at)"
      )
      .order("last_updated_at", { ascending: false })
      .limit(100);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ products: data ?? [], adminMode: true });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ products: [], configured: false });
  }

  const q = (searchParams.get("q") ?? "").trim();
  const category = searchParams.get("category");
  const productId = searchParams.get("productId");
  const country = (searchParams.get("country") ?? "").trim().toUpperCase();
  const trendingOnly = searchParams.get("trending") === "true";
  const dealsOnly = searchParams.get("deals") === "true";
  const limit = Math.min(24, Math.max(1, Number(searchParams.get("limit") ?? 12) || 12));

  let query = supabase
    .from("affiliate_products")
    .select(
      "id, product_id, brand_id, merchant_id, network_id, category_name, product_name, product_description, product_image, price_cents, currency, affiliate_url, commission_rate_bps, commission_note, availability, is_trending, is_deal, country_code, target_countries, expires_at, last_updated_at, affiliate_merchants(id, name, domain, website_url, country), affiliate_networks!inner(id, name, network_key, partnership_status, is_active, disclosure_text), affiliate_links(tracking_code, country_code, is_active, expires_at, link_health_status)"
    )
    .eq("is_approved", true)
    .eq("affiliate_networks.is_active", true)
    .eq("affiliate_networks.partnership_status", "approved")
    .order("last_updated_at", { ascending: false })
    .limit(limit);

  if (q) {
    query = query.or(`product_name.ilike.%${q}%,product_description.ilike.%${q}%`);
  }
  if (category && category !== "All") {
    query = query.eq("category_name", category);
  }
  if (productId) {
    query = query.eq("product_id", productId);
  }
  if (trendingOnly) {
    query = query.eq("is_trending", true);
  }
  if (dealsOnly) {
    query = query.eq("is_deal", true);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ products: [], error: error.message });
  }

  const nowMs = Date.now();
  const filtered = (data ?? []).filter((p) => {
    if (p.expires_at && new Date(p.expires_at).getTime() <= nowMs) return false;
    if (country && country !== "GLOBAL") {
      const targetList = Array.isArray(p.target_countries)
        ? p.target_countries.map((c: string) => c.toUpperCase())
        : [];
      const rowCountry = (p.country_code ?? "Global").toUpperCase();
      if (
        rowCountry !== "GLOBAL" &&
        rowCountry !== country &&
        !targetList.includes("GLOBAL") &&
        !targetList.includes(country)
      ) {
        return false;
      }
    }
    return true;
  });

  const safeProducts = filtered.map((p) => {
    const links = Array.isArray(p.affiliate_links) ? p.affiliate_links : [];
    const activeLink =
      links.find(
        (l) =>
          l.is_active &&
          l.link_health_status !== "broken" &&
          (!country || l.country_code?.toUpperCase() === country) &&
          (!l.expires_at || new Date(l.expires_at).getTime() > nowMs)
      ) ??
      links.find(
        (l) =>
          l.is_active &&
          l.link_health_status !== "broken" &&
          (!l.expires_at || new Date(l.expires_at).getTime() > nowMs)
      );

    const net = p.affiliate_networks as unknown as {
      name?: string;
      network_key?: string;
      disclosure_text?: string;
    } | null;
    const merch = p.affiliate_merchants as unknown as {
      name?: string;
      domain?: string;
      website_url?: string;
      country?: string;
    } | null;

    return {
      id: p.id,
      productId: p.product_id,
      brandId: p.brand_id,
      categoryName: p.category_name,
      productName: p.product_name,
      productDescription: p.product_description,
      productImage: p.product_image,
      priceCents: p.price_cents,
      currency: p.currency,
      availability: p.availability,
      countryCode: p.country_code ?? "Global",
      commissionNote: p.commission_note,
      commissionRateBps: p.commission_rate_bps,
      isTrending: p.is_trending,
      isDeal: p.is_deal,
      lastUpdatedAt: p.last_updated_at,
      merchantName: merch?.name ?? "Affiliate Partner",
      merchantDomain: merch?.domain ?? "",
      merchantWebsite: merch?.website_url ?? "",
      merchantCountry: merch?.country ?? p.country_code ?? "Global",
      networkName: net?.name ?? "Affiliate Network",
      disclosureText:
        net?.disclosure_text ??
        "Affiliate Partner Link: Purchases complete on the merchant's website. BRANDORA may earn a commission on qualifying orders.",
      externalCheckoutNotice:
        "Checkout happens directly on the participating merchant website.",
      redirectUrl: activeLink
        ? `/r/${encodeURIComponent(activeLink.tracking_code)}`
        : null,
      destinationUrl: p.affiliate_url,
      isAffiliate: true,
    };
  });

  return NextResponse.json({ products: safeProducts, configured: true });
}

export async function POST(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "products.moderate"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const merchantId = String(body.merchantId ?? "").trim();
  const networkId = String(body.networkId ?? "").trim();
  const brandId = typeof body.brandId === "string" && body.brandId ? body.brandId : null;
  const productId = typeof body.productId === "string" && body.productId ? body.productId : null;
  const categoryName = String(body.categoryName ?? "General").trim();
  const productName = String(body.productName ?? "").trim();
  const productDescription = String(body.productDescription ?? "").trim();
  const productImage =
    typeof body.productImage === "string" && body.productImage.trim()
      ? body.productImage.trim()
      : null;
  const priceDollars = Number(body.price);
  const currency = String(body.currency ?? "USD").toUpperCase();
  const affiliateUrl = String(body.affiliateUrl ?? "").trim();
  const countryCode = String(body.countryCode ?? "Global").trim() || "Global";
  const targetCountries = Array.isArray(body.targetCountries)
    ? body.targetCountries.map((c) => String(c).trim()).filter(Boolean)
    : [countryCode];
  const commissionRateBps =
    body.commissionRatePercent !== undefined && body.commissionRatePercent !== ""
      ? Math.round(Number(body.commissionRatePercent) * 100)
      : null;
  const commissionNote = String(
    body.commissionNote ?? "Confirmed network commission rate applies"
  ).trim();
  const availability = String(body.availability ?? "in_stock");
  const isApproved = Boolean(body.isApproved);
  const isTrending = Boolean(body.isTrending);
  const isDeal = Boolean(body.isDeal);
  const campaignId =
    typeof body.campaignId === "string" && body.campaignId.trim()
      ? body.campaignId.trim()
      : null;
  const expiresAt =
    typeof body.expiresAt === "string" && body.expiresAt
      ? new Date(body.expiresAt).toISOString()
      : null;

  if (!merchantId || !networkId || productName.length < 2) {
    return NextResponse.json(
      { error: "merchantId, networkId, and productName are required." },
      { status: 400 }
    );
  }
  if (!Number.isFinite(priceDollars) || priceDollars < 0) {
    return NextResponse.json(
      { error: "Valid non-negative price is required." },
      { status: 400 }
    );
  }
  if (!isValidAdDestinationUrl(affiliateUrl)) {
    return NextResponse.json(
      { error: "Valid public HTTPS/HTTP affiliateUrl is required." },
      { status: 400 }
    );
  }

  const { data: prod, error } = await supabase
    .from("affiliate_products")
    .insert({
      product_id: productId,
      brand_id: brandId,
      merchant_id: merchantId,
      network_id: networkId,
      category_name: categoryName,
      product_name: productName,
      product_description: productDescription,
      product_image: productImage,
      price_cents: Math.round(priceDollars * 100),
      currency,
      affiliate_url: affiliateUrl,
      country_code: countryCode,
      target_countries: targetCountries,
      commission_rate_bps: commissionRateBps,
      commission_note: commissionNote,
      availability,
      is_approved: isApproved,
      is_trending: isTrending,
      is_deal: isDeal,
      expires_at: expiresAt,
      last_updated_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error || !prod) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create affiliate product." },
      { status: 400 }
    );
  }

  const trackingCode = generateTrackingCode("AFF");
  const { data: link } = await supabase
    .from("affiliate_links")
    .insert({
      tracking_code: trackingCode,
      affiliate_product_id: prod.id,
      network_id: networkId,
      merchant_id: merchantId,
      destination_url: affiliateUrl,
      country_code: countryCode,
      campaign_id: campaignId,
      campaign_source: String(body.campaignSource ?? "discovery"),
      is_active: true,
      expires_at: expiresAt,
    })
    .select()
    .single();

  await writeAdminAuditLog({
    actorId: session.userId,
    brandId,
    action: "affiliate_product.created",
    entityType: "affiliate_product",
    entityId: prod.id,
    newValue: { productName, merchantId, networkId, countryCode, trackingCode, isApproved },
  });

  return NextResponse.json({ product: prod, link }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "products.moderate"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "id is required." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    last_updated_at: new Date().toISOString(),
  };
  if (typeof body.isApproved === "boolean") updates.is_approved = body.isApproved;
  if (typeof body.isTrending === "boolean") updates.is_trending = body.isTrending;
  if (typeof body.isDeal === "boolean") updates.is_deal = body.isDeal;
  if (typeof body.availability === "string") updates.availability = body.availability;
  if (typeof body.countryCode === "string" && body.countryCode.trim()) {
    updates.country_code = body.countryCode.trim();
  }
  if (typeof body.affiliateUrl === "string") {
    if (!isValidAdDestinationUrl(body.affiliateUrl)) {
      return NextResponse.json(
        { error: "Invalid destination affiliateUrl." },
        { status: 400 }
      );
    }
    updates.affiliate_url = body.affiliateUrl.trim();
  }

  const { data, error } = await supabase
    .from("affiliate_products")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Update failed." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "affiliate_product.updated",
    entityType: "affiliate_product",
    entityId: id,
    newValue: updates,
  });

  return NextResponse.json({ product: data });
}

export async function DELETE(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "products.moderate"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  if (!id) return NextResponse.json({ error: "id is required." }, { status: 400 });

  const { error } = await supabase.from("affiliate_products").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "affiliate_product.deleted",
    entityType: "affiliate_product",
    entityId: id,
  });

  return NextResponse.json({ deleted: true });
}
