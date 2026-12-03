import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/session";

export async function GET() {
  const { configured, session } = await getSessionContext();
  return NextResponse.json({ configured, user: session });
}
