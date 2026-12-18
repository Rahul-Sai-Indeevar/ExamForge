import { NextResponse } from "next/server";
import { tickParseQueue } from "@/lib/import/queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET ?? process.env.JOB_WORKER_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";

  const authorization = request.headers.get("authorization");
  const headerSecret = request.headers.get("x-cron-secret");
  return authorization === `Bearer ${secret}` || headerSecret === secret;
}

async function handle(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized worker request." }, { status: 401 });
  }

  const url = new URL(request.url);
  const limitParam = Number(url.searchParams.get("limit") ?? "1");
  const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(5, Math.floor(limitParam))) : 1;

  try {
    const results = await tickParseQueue(limit);
    return NextResponse.json({ ok: true, processed: results });
  } catch (error) {
    console.error("Parse queue tick failed:", error);
    return NextResponse.json(
      { ok: false, error: "The parse queue worker failed." },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
