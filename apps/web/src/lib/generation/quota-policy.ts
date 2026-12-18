/** Pure generation quota rules; dependency-free so unit tests can import them. */

export const DEFAULT_GENERATION_DAILY_LIMIT = 5;
const MAX_GENERATION_DAILY_LIMIT = 100;

export function resolveGenerationDailyLimit(
  raw: string | number | undefined = process.env.GENERATION_DAILY_LIMIT,
): number {
  if (typeof raw === "string" && raw.trim() === "") return DEFAULT_GENERATION_DAILY_LIMIT;
  const parsed = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(parsed)) return DEFAULT_GENERATION_DAILY_LIMIT;
  return Math.max(1, Math.min(MAX_GENERATION_DAILY_LIMIT, Math.floor(parsed)));
}

/** UTC midnight for the calendar day containing `now`. */
export function utcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Stripe-style UTC day key; one daily row per user per calendar day. */
export function generationQuotaKey(userId: string, now: Date): string {
  return `generate:daily:${userId}:${utcDayStart(now).toISOString().slice(0, 10)}`;
}

/** When the current daily allowance resets. */
export function generationQuotaResetsAt(now: Date): Date {
  return new Date(utcDayStart(now).getTime() + 24 * 60 * 60 * 1000);
}
