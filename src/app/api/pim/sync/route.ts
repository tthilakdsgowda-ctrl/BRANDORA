import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { validateSafeExternalUrl, checkPublicRateLimit } from "@/lib/security/trust";
import { recordAuditLog } from "@/lib/brand/serverHelpers";
import { dispatchPriceDropAlertsForProduct } from "@/lib/rewards/loyalty";

export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get("brandId")?.trim();
  if (!brandId) {
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  const [{ data: feeds }, { data: syncLogs }, { data: history }] = await Promise.all([
    supabase.from("pim_feeds").select("*").eq("brand_id", brandId).order("created_at", { ascending: false }),
    supabase.from("pim_sync_logs").select("*").eq("brand_id", brandId).order("started_at", { ascending: false }).limit(30),
    supabase
      .from("product_history")
      .select("*, products(title, sku)")
      .eq("brand_id", brandId)
      .order("synced_at", { ascending: false })
      .limit(50),
  ]);

  return NextResponse.json({
    feeds: feeds ?? [],
    syncLogs: syncLogs ?? [],
    history: history ?? [],
  });
}

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  if (!checkPublicRateLimit(`pim-sync:${session.userId}`, 10, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Sync rate limit exceeded." }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const brandId = String(body.brandId ?? "");
  const action = String(body.action ?? "register_feed");

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id")
    .eq("id", brandId)
    .single();

  if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  if (action === "register_feed") {
    const feedName = String(body.feedName ?? "").trim();
    const sourceType = String(body.sourceType ?? "scheduled_feed");
    const feedUrl = String(body.feedUrl ?? "").trim();
    const scheduleCron = String(body.scheduleCron ?? "0 */6 * * *").trim();

    if (feedName.length < 2 || !["scheduled_feed", "merchant_api"].includes(sourceType)) {
      return NextResponse.json({ error: "Valid feedName and sourceType required." }, { status: 400 });
    }
    const urlCheck = validateSafeExternalUrl(feedUrl);
    if (!urlCheck.safe || !feedUrl.startsWith("https://")) {
      return NextResponse.json(
        { error: "Feed / Merchant API URL must be a verified public HTTPS endpoint." },
        { status: 400 }
      );
    }

    const { data: feed, error } = await supabase
      .from("pim_feeds")
      .insert({
        brand_id: brandId,
        feed_name: feedName,
        source_type: sourceType,
        feed_url: feedUrl,
        schedule_cron: scheduleCron,
        is_approved_source: false,
        is_active: false,
        created_by: session.userId,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ feed }, { status: 201 });
  }

  if (action === "check_broken_urls") {
    const { data: prods } = await supabase
      .from("products")
      .select("id, official_store_url")
      .eq("brand_id", brandId)
      .limit(25);

    const { data: logRow } = await supabase
      .from("pim_sync_logs")
      .insert({
        brand_id: brandId,
        trigger_mode: "manual",
        status: "running",
      })
      .select("id")
      .single();

    let brokenCount = 0;
    const errors: string[] = [];

    for (const p of prods ?? []) {
      const safety = validateSafeExternalUrl(p.official_store_url);
      let isBroken = !safety.safe;
      if (safety.safe) {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 3500);
          const res = await fetch(p.official_store_url, {
            method: "HEAD",
            signal: ctrl.signal,
            redirect: "follow",
          });
          clearTimeout(timer);
          if (res.status >= 400 && res.status !== 405 && res.status !== 403) {
            isBroken = true;
            errors.push(`${p.official_store_url} returned HTTP ${res.status}`);
          }
        } catch (err) {
          isBroken = true;
          errors.push(
            `${p.official_store_url}: ${err instanceof Error ? err.message : "Network failure"}`
          );
        }
      }

      if (isBroken) brokenCount += 1;
      await supabase
        .from("products")
        .update({ has_broken_url: isBroken, last_synced_at: new Date().toISOString() })
        .eq("id", p.id);
    }

    if (logRow) {
      await supabase
        .from("pim_sync_logs")
        .update({
          items_checked: (prods ?? []).length,
          broken_urls_detected: brokenCount,
          status: errors.length > 0 ? "partial" : "success",
          error_details: errors.slice(0, 50),
          finished_at: new Date().toISOString(),
        })
        .eq("id", logRow.id);
    }

    return NextResponse.json({
      checked: (prods ?? []).length,
      brokenUrlsDetected: brokenCount,
      errors,
    });
  }

  if (action === "sync_feed") {
    const feedId = String(body.feedId ?? "");
    const { data: feed } = await supabase
      .from("pim_feeds")
      .select("*")
      .eq("id", feedId)
      .eq("brand_id", brandId)
      .single();

    if (!feed) {
      return NextResponse.json({ error: "Feed source not found." }, { status: 404 });
    }
    if (!feed.is_approved_source || !feed.is_active) {
      return NextResponse.json(
        { error: "Only administrator-approved and active feeds may synchronize catalog updates." },
        { status: 403 }
      );
    }

    const safety = validateSafeExternalUrl(feed.feed_url);
    if (!safety.safe) {
      return NextResponse.json({ error: safety.reason ?? "Unsafe feed URL." }, { status: 400 });
    }

    const { data: logRow } = await supabase
      .from("pim_sync_logs")
      .insert({
        feed_id: feed.id,
        brand_id: brandId,
        trigger_mode: feed.source_type,
        status: "running",
      })
      .select("id")
      .single();

    let pricesUpdated = 0;
    let availabilityUpdated = 0;
    let checked = 0;
    const syncErrors: string[] = [];

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(feed.feed_url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`Feed responded with HTTP ${res.status}`);
      }
      const items = await res.json();
      if (!Array.isArray(items)) {
        throw new Error("Expected JSON array of feed items [{ sku, price, availability }].");
      }

      for (const item of items.slice(0, 200)) {
        checked += 1;
        const sku = String(item?.sku ?? "").trim();
        if (!sku) continue;
        const { data: existing } = await supabase
          .from("products")
          .select("id, title, price_cents, currency, availability, description, image_url")
          .eq("brand_id", brandId)
          .eq("sku", sku)
          .maybeSingle();
        if (!existing) continue;

        const nextPrice =
          item.price !== undefined && Number.isFinite(Number(item.price))
            ? Math.round(Number(item.price) * 100)
            : existing.price_cents;
        const nextAvail =
          typeof item.availability === "string" &&
          ["in_stock", "out_of_stock", "limited_edition", "pre_order"].includes(item.availability)
            ? item.availability
            : existing.availability;

        if (nextPrice !== existing.price_cents || nextAvail !== existing.availability) {
          if (nextPrice !== existing.price_cents) pricesUpdated += 1;
          if (nextAvail !== existing.availability) availabilityUpdated += 1;

          await supabase
            .from("products")
            .update({
              price_cents: nextPrice,
              availability: nextAvail,
              last_synced_at: new Date().toISOString(),
            })
            .eq("id", existing.id);

          await supabase.from("product_history").insert({
            product_id: existing.id,
            brand_id: brandId,
            changed_by: session.userId,
            change_source: "feed_sync",
            previous_price_cents: existing.price_cents,
            new_price_cents: nextPrice,
            previous_availability: existing.availability,
            new_availability: nextAvail,
            previous_description: existing.description,
            new_description: existing.description,
            previous_image_url: existing.image_url,
            new_image_url: existing.image_url,
          });

          const admin = createSupabaseAdminClient();
          if (admin) {
            await dispatchPriceDropAlertsForProduct(admin, {
              productId: existing.id,
              productTitle: existing.title,
              previousPriceCents: existing.price_cents,
              newPriceCents: nextPrice,
              currency: existing.currency ?? "USD",
              previousAvailability: existing.availability,
              newAvailability: nextAvail,
            });
          }
        }
      }

      if (logRow) {
        await supabase
          .from("pim_sync_logs")
          .update({
            items_checked: checked,
            prices_updated: pricesUpdated,
            availability_updated: availabilityUpdated,
            status: "success",
            finished_at: new Date().toISOString(),
          })
          .eq("id", logRow.id);
      }

      await supabase
        .from("pim_feeds")
        .update({ last_sync_at: new Date().toISOString(), last_status: "success", last_error: null })
        .eq("id", feed.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Feed sync failed.";
      syncErrors.push(msg);

      if (logRow) {
        await supabase
          .from("pim_sync_logs")
          .update({
            items_checked: checked,
            status: "failed",
            error_details: syncErrors,
            finished_at: new Date().toISOString(),
          })
          .eq("id", logRow.id);
      }
      await supabase
        .from("pim_feeds")
        .update({ last_sync_at: new Date().toISOString(), last_status: "failed", last_error: msg })
        .eq("id", feed.id);

      return NextResponse.json({ synced: false, error: msg }, { status: 502 });
    }

    await recordAuditLog(supabase, {
      brandId,
      action: "pim.feed_sync",
      entityType: "pim_feed",
      entityId: feed.id,
      newValue: { checked, pricesUpdated, availabilityUpdated },
    });

    return NextResponse.json({
      synced: true,
      checked,
      pricesUpdated,
      availabilityUpdated,
    });
  }

  return NextResponse.json({ error: "Unsupported sync action." }, { status: 400 });
}
