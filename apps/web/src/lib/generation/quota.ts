import "server-only";

import { eq, sql } from "drizzle-orm";
import { getDb, rateLimits } from "@examforge/db";
import {
  generationQuotaKey,
  generationQuotaResetsAt,
  resolveGenerationDailyLimit,
  utcDayStart,
} from "./quota-policy";
import type { GenerationQuotaInfo } from "./schema";

function buildQuota(limit: number, used: number, now: Date): GenerationQuotaInfo {
  const boundedUsed = Math.max(0, used);
  return {
    limit,
    used: boundedUsed,
    remaining: Math.max(0, limit - boundedUsed),
    resetsAt: generationQuotaResetsAt(now).toISOString(),
  };
}

export async function getGenerationQuota(
  userId: string,
  now: Date = new Date(),
): Promise<GenerationQuotaInfo> {
  const db = getDb();
  const limit = resolveGenerationDailyLimit();
  const key = generationQuotaKey(userId, now);
  const [row] = await db
    .select({ count: rateLimits.count })
    .from(rateLimits)
    .where(eq(rateLimits.key, key))
    .limit(1);

  return buildQuota(limit, row?.count ?? 0, now);
}

export interface QuotaReservation {
  allowed: boolean;
  quota: GenerationQuotaInfo;
  /** Instant used to derive the quota key; pass this to a refund after midnight UTC. */
  reservedAt: Date;
}

/**
 * Reserve one daily generation before calling Gemini. The row is locked until
 * the transaction commits so concurrent submissions cannot overspend quota.
 * Failed generations are refunded with releaseGenerationQuota.
 */
export async function reserveGenerationQuota(
  userId: string,
  now: Date = new Date(),
): Promise<QuotaReservation> {
  const db = getDb();
  const limit = resolveGenerationDailyLimit();
  const key = generationQuotaKey(userId, now);
  const windowStart = utcDayStart(now);
  const reservedAt = now;

  return db.transaction(async (tx) => {
    await tx
      .insert(rateLimits)
      .values({ key, windowStart, count: 0, updatedAt: now })
      .onConflictDoNothing({ target: rateLimits.key });

    const [existing] = await tx
      .select({ count: rateLimits.count })
      .from(rateLimits)
      .where(eq(rateLimits.key, key))
      .for("update")
      .limit(1);

    const used = existing?.count ?? 0;
    if (used >= limit) {
      return { allowed: false, quota: buildQuota(limit, used, now), reservedAt };
    }

    const [updated] = await tx
      .update(rateLimits)
      .set({ count: used + 1, windowStart, updatedAt: now })
      .where(eq(rateLimits.key, key))
      .returning({ count: rateLimits.count });

    return {
      allowed: true,
      quota: buildQuota(limit, updated?.count ?? used + 1, now),
      reservedAt,
    };
  });
}

/** Refund a reservation when no test was created. */
export async function releaseGenerationQuota(
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  const db = getDb();
  const key = generationQuotaKey(userId, now);

  await db
    .update(rateLimits)
    .set({ count: sql`greatest(${rateLimits.count} - 1, 0)`, updatedAt: new Date() })
    .where(eq(rateLimits.key, key));
}
