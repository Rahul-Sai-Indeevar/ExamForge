import "server-only";

import { getDb, telemetryEvents } from "@examforge/db";

export type TelemetryCategory = "funnel" | "error" | "action";

export interface TrackEventOptions {
  category?: TelemetryCategory;
  userId?: string | null;
  path?: string | null;
  payload?: Record<string, unknown>;
}

function safePayload(payload: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!payload) return {};
  try {
    const encoded = JSON.stringify(payload);
    if (!encoded || encoded.length > 4000) return {};
    return JSON.parse(encoded) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/**
 * Best-effort first-party funnel/action event. Never throws: observability must
 * never break a signup, import, publish or attempt submission.
 */
export async function trackEvent(name: string, options: TrackEventOptions = {}): Promise<void> {
  try {
    const db = getDb();
    await db.insert(telemetryEvents).values({
      category: options.category ?? "funnel",
      name: name.slice(0, 80),
      userId: options.userId ?? null,
      path: options.path?.slice(0, 200) ?? null,
      payload: safePayload(options.payload),
    });
  } catch (error) {
    console.error(`Telemetry event failed (${name}):`, error);
  }
}

/** Persist a concise server error for the admin ops view while keeping it non-fatal. */
export async function captureError(
  name: string,
  error: unknown,
  options: Omit<TrackEventOptions, "category" | "payload"> & {
    payload?: Record<string, unknown>;
  } = {},
): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  console.error(`[${name}]`, error);

  await trackEvent(name, {
    category: "error",
    userId: options.userId,
    path: options.path,
    payload: {
      ...options.payload,
      message: message.slice(0, 500),
      ...(stack ? { stack: stack.slice(0, 2000) } : {}),
    },
  });
}
