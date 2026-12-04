import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getSessionContext,
  supabaseNotConfiguredResponse,
  type AdminSubRole,
  type AuthenticatedContext,
} from "@/lib/auth/session";

export type AdminPermission =
  | "dashboard.read"
  | "brands.read"
  | "brands.moderate"
  | "verifications.moderate"
  | "products.read"
  | "products.moderate"
  | "ads.moderate"
  | "customers.read"
  | "customers.manage"
  | "content.manage"
  | "financials.read"
  | "payments.refund"
  | "plans.manage"
  | "pricing.manage"
  | "reports.financial"
  | "reports.operational"
  | "audit.read"
  | "roles.manage";

const ALL_PERMISSIONS: AdminPermission[] = [
  "dashboard.read",
  "brands.read",
  "brands.moderate",
  "verifications.moderate",
  "products.read",
  "products.moderate",
  "ads.moderate",
  "customers.read",
  "customers.manage",
  "content.manage",
  "financials.read",
  "payments.refund",
  "plans.manage",
  "pricing.manage",
  "reports.financial",
  "reports.operational",
  "audit.read",
  "roles.manage",
];

export const ADMIN_ROLE_PERMISSIONS: Record<AdminSubRole, Set<AdminPermission>> = {
  super_admin: new Set(ALL_PERMISSIONS),
  admin: new Set(ALL_PERMISSIONS.filter((p) => p !== "roles.manage")),
  moderator: new Set<AdminPermission>([
    "dashboard.read",
    "brands.read",
    "brands.moderate",
    "verifications.moderate",
    "products.read",
    "products.moderate",
    "ads.moderate",
    "reports.operational",
    "audit.read",
  ]),
  finance_admin: new Set<AdminPermission>([
    "dashboard.read",
    "financials.read",
    "payments.refund",
    "plans.manage",
    "pricing.manage",
    "reports.financial",
    "audit.read",
  ]),
  support_admin: new Set<AdminPermission>([
    "dashboard.read",
    "customers.read",
    "customers.manage",
    "reports.operational",
    "audit.read",
  ]),
};

export const ADMIN_ROLE_LABELS: Record<AdminSubRole, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  moderator: "Moderator",
  finance_admin: "Finance Admin",
  support_admin: "Support Admin",
};

export function hasAdminPermission(
  adminRole: AdminSubRole | null,
  permission: AdminPermission
): boolean {
  if (!adminRole) return false;
  return ADMIN_ROLE_PERMISSIONS[adminRole]?.has(permission) ?? false;
}

/**
 * Server-side permission enforcement for all Admin Control Center API routes.
 * Rejects unauthenticated (401), suspended/non-admin (403), and missing permission (403).
 */
export async function requireAdminPermission(
  permission: AdminPermission
): Promise<{
  errorResponse: NextResponse | null;
  session: AuthenticatedContext | null;
  supabase: SupabaseClient | null;
}> {
  const { configured, session } = await getSessionContext();
  if (!configured) {
    return {
      errorResponse: supabaseNotConfiguredResponse(),
      session: null,
      supabase: null,
    };
  }
  if (!session) {
    return {
      errorResponse: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
      session: null,
      supabase: null,
    };
  }
  if (session.role !== "admin" || session.accountStatus !== "active") {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden: active administrator account required." },
        { status: 403 }
      ),
      session: null,
      supabase: null,
    };
  }

  const effectiveRole: AdminSubRole = session.adminRole ?? "super_admin";
  if (!hasAdminPermission(effectiveRole, permission)) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Forbidden: ${effectiveRole} lacks permission '${permission}'.`,
          requiredPermission: permission,
          adminRole: effectiveRole,
        },
        { status: 403 }
      ),
      session: null,
      supabase: null,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      errorResponse: supabaseNotConfiguredResponse(),
      session: null,
      supabase: null,
    };
  }

  return { errorResponse: null, session: { ...session, adminRole: effectiveRole }, supabase };
}

/**
 * Records full admin audit log entry including previous_value, new_value, and reason.
 */
export async function writeAdminAuditLog(params: {
  actorId: string;
  brandId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  try {
    await admin.from("audit_logs").insert({
      actor_id: params.actorId,
      brand_id: params.brandId ?? null,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      previous_value: params.previousValue ?? null,
      new_value: params.newValue ?? null,
      reason: params.reason ?? null,
      metadata: params.metadata ?? {},
    });
  } catch {
    // Non-blocking audit helper when schema is behind
  }
}

// In-memory sliding-window rate limiter per admin action bucket
const rateBuckets = new Map<string, number[]>();

export function checkAdminRateLimit(
  actorId: string,
  bucketKey: string,
  maxPerMinute = 60
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowStart = now - 60_000;
  const key = `${actorId}:${bucketKey}`;
  const existing = (rateBuckets.get(key) ?? []).filter((t) => t > windowStart);

  if (existing.length >= maxPerMinute) {
    const oldest = existing[0] ?? now;
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000)),
    };
  }

  existing.push(now);
  rateBuckets.set(key, existing);
  return { allowed: true, retryAfterSec: 0 };
}
