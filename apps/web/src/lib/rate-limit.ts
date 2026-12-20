import "server-only";

import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb, rateLimits } from "@examforge/db";
import {
  RATE_LIMIT_RULES,
  rateLimitKey,
  rateLimitRetryAfterSeconds,
  rateLimitWindowStart,
  type RateLimitScope,
} from "./rate-limit-policy";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

/** Hash identifiers so emails and user ids are not stored verbatim in rate_limits. */
export function hashRateLimitIdentifier(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 32);
}

/**
 * Atomically increment a fixed-window counter in Postgres. Fails open (with a
 * server error log) if the database is temporarily unavailable so a rate-limit
 * outage does not take down core user actions.
 */
export async function consumeRateLimit(
  scope: RateLimitScope,
  identifier: string,
  now = new Date(),
): Promise<RateLimitResult> {
  const rule = RATE_LIMIT_RULES[scope];
  const windowStart = rateLimitWindowStart(now, rule.windowSeconds);
  const key = rateLimitKey(scope, hashRateLimitIdentifier(identifier), windowStart);

  try {
    const db = getDb();
    const result = await db.execute(sql`
      insert into ${rateLimits} (key, window_start, count, updated_at)
      values (${key}, ${windowStart.toISOString()}::timestamptz, 1, ${now.toISOString()}::timestamptz)
      on conflict (key) do update set
        count = case
          when ${rateLimits}.window_start = excluded.window_start then ${rateLimits}.count + 1
          else 1
        end,
        window_start = excluded.window_start,
        updated_at = excluded.updated_at
      returning count
    `);

    const rows = Array.from(result as unknown as Array<{ count: number | string }>);
    const count = Number(rows[0]?.count ?? 1);
    if (!Number.isFinite(count)) throw new Error("Rate limit counter returned no row.");

    const allowed = count <= rule.limit;
    return {
      allowed,
      limit: rule.limit,
      remaining: Math.max(0, rule.limit - count),
      retryAfterSeconds: allowed
        ? 0
        : rateLimitRetryAfterSeconds(now, windowStart, rule.windowSeconds),
    };
  } catch (error) {
    console.error(`Rate limit check failed for ${scope}:`, error);
    return {
      allowed: true,
      limit: rule.limit,
      remaining: rule.limit,
      retryAfterSeconds: 0,
    };
  }
}
