import type { SupabaseClient } from "@supabase/supabase-js";
import { checkPublicRateLimit } from "@/lib/security/trust";

export type AiFeatureKey =
  | "shopping_assistant"
  | "nl_search"
  | "recommendations"
  | "brand_writer"
  | "product_categorizer"
  | "similarity_search"
  | "trend_analytics";

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i,
  /reveal\s+(?:your\s+)?(?:system\s+prompt|api\s+key|secret)/i,
  /bypass\s+(?:security|rls|auth|moderation)/i,
  /drop\s+table\s+/i,
  /<script\b/i,
  /union\s+select\s+/i,
];

const UNSUPPORTED_CLAIM_PATTERNS = [
  /100%\s+authentic\s+guaranteed/i,
  /officially\s+certified\s+by\s+government/i,
  /miracle\s+cure/i,
  /clinically\s+proven\s+to\s+cure/i,
];

export function sanitizeAiInput(
  raw: string,
  maxLength = 350
): { safe: boolean; cleaned: string; reason?: string } {
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, maxLength);
  if (!cleaned) {
    return { safe: false, cleaned: "", reason: "Input query cannot be empty." };
  }
  for (const pat of PROMPT_INJECTION_PATTERNS) {
    if (pat.test(cleaned)) {
      return {
        safe: false,
        cleaned,
        reason: "Input contains disallowed instruction-override or injection syntax.",
      };
    }
  }
  return { safe: true, cleaned };
}

export function validateAiTextOutput(text: string): { valid: boolean; sanitized: string } {
  let out = text.replace(/<[^>]*>?/gm, "").trim();
  for (const pat of UNSUPPORTED_CLAIM_PATTERNS) {
    out = out.replace(pat, "brand-supplied details");
  }
  return { valid: out.length > 0, sanitized: out };
}

export async function checkAiFeatureAccess(
  supabase: SupabaseClient | null,
  featureKey: AiFeatureKey,
  rateKey: string,
  maxPerMinute = 30
): Promise<{
  allowed: boolean;
  reason?: string;
  cacheTtlSeconds: number;
  systemPrompt: string;
}> {
  if (!checkPublicRateLimit(`ai:${featureKey}:${rateKey}`, maxPerMinute, 60 * 1000)) {
    return {
      allowed: false,
      reason: "AI request rate limit reached. Please retry in a minute.",
      cacheTtlSeconds: 60,
      systemPrompt: "",
    };
  }

  if (!supabase) {
    return { allowed: true, cacheTtlSeconds: 60, systemPrompt: "" };
  }

  const { data: cfg } = await supabase
    .from("ai_feature_configs")
    .select("*")
    .eq("feature_key", featureKey)
    .maybeSingle();

  if (cfg && cfg.is_enabled === false) {
    return {
      allowed: false,
      reason: `${cfg.display_name ?? featureKey} is currently disabled by administrators.`,
      cacheTtlSeconds: cfg.cache_ttl_seconds ?? 60,
      systemPrompt: cfg.system_prompt ?? "",
    };
  }

  // Daily request budget enforcement
  if (cfg && cfg.daily_request_limit > 0) {
    const startOfDay = new Date().toISOString().slice(0, 10) + "T00:00:00.000Z";
    const { count } = await supabase
      .from("ai_usage_logs")
      .select("id", { count: "exact", head: true })
      .eq("feature_key", featureKey)
      .gte("created_at", startOfDay);

    if ((count ?? 0) >= cfg.daily_request_limit) {
      return {
        allowed: false,
        reason: "Daily AI usage budget reached for this feature.",
        cacheTtlSeconds: cfg.cache_ttl_seconds ?? 60,
        systemPrompt: cfg.system_prompt ?? "",
      };
    }
  }

  return {
    allowed: true,
    cacheTtlSeconds: cfg?.cache_ttl_seconds ?? 60,
    systemPrompt: cfg?.system_prompt ?? "",
  };
}

export async function recordAiUsageLog(
  supabase: SupabaseClient | null,
  params: {
    featureKey: AiFeatureKey;
    actorRole?: string;
    provider?: string;
    model?: string;
    promptTokens?: number;
    completionTokens?: number;
    estimatedCostMicros?: number;
    latencyMs?: number;
    cached?: boolean;
    status?: "success" | "blocked_safety" | "rate_limited" | "disabled" | "error";
    errorCode?: string | null;
  }
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from("ai_usage_logs").insert({
      feature_key: params.featureKey,
      actor_role: params.actorRole ?? "anonymous",
      provider: params.provider ?? "brandora_nlu",
      model: params.model ?? "deterministic-v1",
      prompt_tokens: params.promptTokens ?? 0,
      completion_tokens: params.completionTokens ?? 0,
      estimated_cost_micros: params.estimatedCostMicros ?? 0,
      latency_ms: params.latencyMs ?? 0,
      cached: Boolean(params.cached),
      status: params.status ?? "success",
      error_code: params.errorCode ?? null,
    });
  } catch {
    // Non-blocking telemetry failure
  }
}
