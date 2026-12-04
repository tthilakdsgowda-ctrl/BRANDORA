import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("dashboard.read");
  if (errorResponse || !supabase) return errorResponse!;

  const [{ data: experiments, error }, { data: events }] = await Promise.all([
    supabase
      .from("growth_experiments")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("growth_attribution_events")
      .select("experiment_key, variant_key, event_name")
      .not("experiment_key", "is", null)
      .limit(10000),
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Aggregate real per-experiment / per-variant views vs conversions
  const metricsMap = new Map<
    string,
    Map<string, { views: number; conversions: number }>
  >();

  for (const ev of events ?? []) {
    if (!ev.experiment_key) continue;
    const vKey = ev.variant_key || "control";
    if (!metricsMap.has(ev.experiment_key)) {
      metricsMap.set(ev.experiment_key, new Map());
    }
    const varMap = metricsMap.get(ev.experiment_key)!;
    const cur = varMap.get(vKey) ?? { views: 0, conversions: 0 };
    if (ev.event_name === "landing_view") cur.views += 1;
    else cur.conversions += 1;
    varMap.set(vKey, cur);
  }

  const enriched = (experiments ?? []).map((exp) => {
    const varStats = metricsMap.get(exp.experiment_key);
    const variantBreakdown = Array.isArray(exp.variants)
      ? exp.variants.map((v: { key: string; label?: string }) => {
          const stats = varStats?.get(v.key) ?? { views: 0, conversions: 0 };
          const rate =
            stats.views > 0
              ? Number(((stats.conversions / stats.views) * 100).toFixed(2))
              : 0;
          return {
            key: v.key,
            label: v.label || v.key,
            views: stats.views,
            conversions: stats.conversions,
            conversionRatePercent: rate,
          };
        })
      : [];
    return { ...exp, variantBreakdown };
  });

  return NextResponse.json({ experiments: enriched });
}

export async function POST(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission("content.manage");
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const experimentKey = String(body.experimentKey ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_");
  const name = String(body.name ?? "").trim();
  const hypothesis = String(body.hypothesis ?? "").trim();
  const targetRoute = String(body.targetRoute ?? "/").trim();
  const channel = String(body.channel ?? "organic").trim();

  if (experimentKey.length < 3 || name.length < 3) {
    return NextResponse.json(
      { error: "experimentKey (min 3 chars) and name are required." },
      { status: 400 }
    );
  }

  const variants = Array.isArray(body.variants) && body.variants.length >= 2
    ? body.variants
    : [
        { key: "control", label: "Control" },
        { key: "variant_b", label: "Variant B" },
      ];

  const { data: created, error } = await supabase
    .from("growth_experiments")
    .insert({
      experiment_key: experimentKey,
      name,
      hypothesis,
      target_route: targetRoute,
      channel,
      status: "running",
      variants,
      created_by: session.userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "growth_experiment.create",
    entityType: "growth_experiment",
    entityId: created.id,
    newValue: { experimentKey, targetRoute, channel },
  });

  return NextResponse.json({ experiment: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission("content.manage");
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const id = String(body.id ?? "");
  const status = String(body.status ?? "");
  if (!id || !["draft", "running", "paused", "completed"].includes(status)) {
    return NextResponse.json(
      { error: "Valid experiment id and status required." },
      { status: 400 }
    );
  }

  const { data: updated, error } = await supabase
    .from("growth_experiments")
    .update({ status })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAdminAuditLog({
    actorId: session.userId,
    action: `growth_experiment.${status}`,
    entityType: "growth_experiment",
    entityId: id,
    newValue: { status },
  });

  return NextResponse.json({ experiment: updated });
}
