import { NextRequest, NextResponse } from "next/server";
import { purgeOldFailedUploads } from "@/lib/failed-upload-retention";

export const dynamic = "force-dynamic";

function authorized(request: NextRequest) {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return false;
  const header = request.headers.get("authorization");
  return header === `Bearer ${expected}`;
}

/** Vercel Cron (optional): purges failed-upload rows older than 30 days. Also runs on each new insert. */
export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const deleted = await purgeOldFailedUploads();
  return NextResponse.json({ deleted });
}