import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getSessionContext,
  requireRole,
  supabaseNotConfiguredResponse,
} from "@/lib/auth/session";
import {
  isValidHttpUrl,
  parsePagination,
  slugify,
} from "@/lib/validation/schemas";
import {
  getBrandSubscription,
  recordAuditLog,
} from "@/lib/brand/serverHelpers";

const ALLOWED_CURRENCIES = new Set(["USD", "EUR", "GBP"]);

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);
  const q = (searchParams.get("q") ?? "").trim();
  const categoryId = searchParams.get("categoryId");
  const brandId = searchParams.get("brandId");
  const minPrice = Number(searchParams.get("minPrice") ?? "");
  const maxPrice = Number(searchParams.get("maxPrice") ?? "");
  const sort = searchParams.get("sort") ?? "newest";
  const mine = searchParams.get("mine") === "true";

  let query = supabase
    .from("products")
    .select(
      "*, brands!inner(id, slug, name, country, approval_status, is_verified), product_images(*), categories(id, name, slug)",
      { count: "exact" }
    )
    .range(from, to);

  if (mine) {
    const { session } = await getSessionContext();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required for mine=true." },
        { status: 401 }
      );
    }
    query = query.eq("brands.owner_id", session.userId);
  } else {
    query = query
      .eq("listing_status", "published")
      .eq("brands.approval_status", "approved");
  }

  if (categoryId) query = query.eq("category_id", categoryId);
  if (brandId) query = query.eq("brand_id", brandId);
  if (!Number.isNaN(minPrice) && minPrice > 0) {
    query = query.gte("price_cents", Math.round(minPrice * 100));
  }
  if (!Number.isNaN(maxPrice) && maxPrice > 0) {
    query = query.lte("price_cents", Math.round(maxPrice * 100));
  }
  if (q) {
    query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
  }

  if (sort === "price-asc") {
    query = query.order("price_cents", { ascending: true });
  } else if (sort === "price-desc") {
    query = query.order("price_cents", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  const { data, count, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    products: data ?? [],
    pagination: {
      page,
      limit,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / limit),
    },
  });
}

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole([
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

  const brandId = String(body.brandId ?? "");
  const categoryId = String(body.categoryId ?? "");
  const title = String(body.title ?? "").trim();
  const description = String(body.description ?? "").trim();
  const priceDollars = Number(body.price);
  const currency = String(body.currency ?? "USD").toUpperCase();
  const officialStoreUrl = String(body.officialStoreUrl ?? "").trim();
  const availability = String(body.availability ?? "in_stock");
  const requestedStatus = body.listingStatus === "draft" ? "draft" : "pending";

  if (!brandId || !categoryId) {
    return NextResponse.json(
      { error: "brandId and categoryId are required." },
      { status: 400 }
    );
  }
  if (title.length < 2) {
    return NextResponse.json(
      { error: "Product title must be at least 2 characters." },
      { status: 400 }
    );
  }
  if (Number.isNaN(priceDollars) || priceDollars < 0) {
    return NextResponse.json(
      { error: "Valid non-negative price is required." },
      { status: 400 }
    );
  }
  if (!ALLOWED_CURRENCIES.has(currency)) {
    return NextResponse.json(
      { error: "Currency must be USD, EUR, or GBP." },
      { status: 400 }
    );
  }
  if (!isValidHttpUrl(officialStoreUrl)) {
    return NextResponse.json(
      { error: "Valid official store URL (https://...) is required." },
      { status: 400 }
    );
  }

  // Ownership check
  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id")
    .eq("id", brandId)
    .single();

  if (
    !brand ||
    (brand.owner_id !== session.userId && session.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Forbidden: you do not own this brand." },
      { status: 403 }
    );
  }

  // Server-side subscription listing limit check
  const sub = await getBrandSubscription(supabase, brandId);
  const { count: existingCount } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", brandId)
    .neq("listing_status", "archived");

  if ((existingCount ?? 0) >= sub.productLimit) {
    return NextResponse.json(
      {
        error: `Listing limit reached (${sub.productLimit} products on ${sub.plan.toUpperCase()} plan). Upgrade to Pro for higher limits.`,
        code: "PLAN_LIMIT_REACHED",
      },
      { status: 403 }
    );
  }

  const baseSlug = slugify(title) || `product-${Date.now()}`;

  const { data: product, error } = await supabase
    .from("products")
    .insert({
      brand_id: brandId,
      category_id: categoryId,
      slug: `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      description,
      price_cents: Math.round(priceDollars * 100),
      currency,
      official_store_url: officialStoreUrl,
      availability,
      listing_status: requestedStatus,
    })
    .select()
    .single();

  if (error || !product) {
    return NextResponse.json(
      { error: error?.message ?? "Product creation failed." },
      { status: 400 }
    );
  }

  // Attach uploaded product images if provided
  if (Array.isArray(body.images) && body.images.length > 0) {
    const imgs = body.images
      .filter(
        (img): img is { storagePath: string; publicUrl: string } =>
          Boolean(
            img &&
              typeof (img as { storagePath?: unknown }).storagePath === "string" &&
              typeof (img as { publicUrl?: unknown }).publicUrl === "string"
          )
      )
      .map((img, idx) => ({
        product_id: product.id,
        storage_path: img.storagePath,
        public_url: img.publicUrl,
        alt_text: title,
        sort_order: idx,
        is_primary: idx === 0,
      }));
    if (imgs.length > 0) {
      await supabase.from("product_images").insert(imgs);
    }
  }

  await recordAuditLog(supabase, {
    brandId,
    action: "product.created",
    entityType: "product",
    entityId: product.id,
    metadata: { title, currency, priceDollars },
  });

  return NextResponse.json({ product }, { status: 201 });
}
