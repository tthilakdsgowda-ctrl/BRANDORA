import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Liveness & non-sensitive environment readiness endpoint for uptime monitors
 * (Vercel Health Check, BetterStack, UptimeRobot). Never returns secret values.
 */
export async function GET() {
  const checks = {
    supabasePublic: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
    ),
    supabaseServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
    siteOrigin: Boolean(process.env.NEXT_PUBLIC_SITE_URL?.trim()),
    stripeConfigured: Boolean(
      process.env.STRIPE_SECRET_KEY?.trim() &&
        process.env.STRIPE_WEBHOOK_SECRET?.trim()
    ),
    razorpayConfigured: Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() &&
        process.env.RAZORPAY_KEY_SECRET?.trim() &&
        process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
    ),
  };

  const coreReady = checks.supabasePublic && checks.supabaseServiceRole;

  return NextResponse.json(
    {
      status: coreReady ? "ok" : "degraded",
      service: "brandora-web",
      timestamp: new Date().toISOString(),
      checks,
    },
    {
      status: coreReady ? 200 : 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
