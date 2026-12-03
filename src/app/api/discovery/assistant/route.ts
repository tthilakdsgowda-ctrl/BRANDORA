import { NextResponse } from "next/server";
import { runShoppingAssistant } from "@/lib/discovery/assistant";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const query = String(body.query ?? "").trim();
  if (!query) {
    return NextResponse.json(
      { error: "Please enter a shopping question or product request." },
      { status: 400 }
    );
  }

  const response = runShoppingAssistant(query);
  return NextResponse.json(response);
}
