import { NextResponse } from "next/server";
import { z } from "zod";
import { captureError } from "@/lib/observability";
import { consumeRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const clientErrorSchema = z.object({
  message: z.string().trim().min(1).max(500),
  digest: z.string().trim().max(120).optional(),
  path: z.string().trim().max(200).optional(),
});

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const agent = request.headers.get("user-agent")?.slice(0, 80) ?? "";
  return `${forwarded}:${agent}`;
}

/** Receives sanitised client error-boundary reports; never exposes DB details. */
export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const parsed = clientErrorSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const limit = await consumeRateLimit("telemetry:error", clientKey(request));
  if (!limit.allowed) {
    // Silently ignore bursts; the request itself was well-formed but low value.
    return NextResponse.json({ ok: true }, { status: 202 });
  }

  await captureError("client_error", new Error(parsed.data.message), {
    path: parsed.data.path ?? null,
    payload: { digest: parsed.data.digest ?? null },
  });

  return NextResponse.json({ ok: true });
}
