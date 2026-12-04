import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isValidEmail } from "@/lib/validation/schemas";
import { checkPublicRateLimit } from "@/lib/security/trust";

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!checkPublicRateLimit(`newsletter:${ip}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many subscription attempts. Please wait a few minutes." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const consentGranted = body.consentGranted !== false;

  if (!isValidEmail(email)) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }
  if (!consentGranted) {
    return NextResponse.json(
      { error: "Explicit newsletter consent is required." },
      { status: 400 }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "Newsletter subscription storage requires Supabase database configuration.",
      },
      { status: 503 }
    );
  }

  const { error } = await supabase.from("newsletter_subscribers").upsert(
    {
      email,
      source: String(body.source ?? "homepage").slice(0, 40),
      consent_granted: true,
    },
    { onConflict: "email" }
  );

  if (error) {
    return NextResponse.json(
      { error: "Unable to record subscription right now." },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      subscribed: true,
      message: "Subscribed to BRANDORA weekly curated brand dispatches.",
    },
    { status: 201 }
  );
}
