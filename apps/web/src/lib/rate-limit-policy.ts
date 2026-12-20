export interface RateLimitRule {
  limit: number;
  windowSeconds: number;
}

/**
 * Shared fixed-window throttles for user-initiated mutations. Kept generous
 * enough for normal exam/import workflows while blunting scripted abuse of a
 * single account. AI generation has its own UTC-day quota in `generation/quota`.
 */
export const RATE_LIMIT_RULES = {
  "auth:signin": { limit: 30, windowSeconds: 15 * 60 },
  "auth:signup": { limit: 10, windowSeconds: 60 * 60 },
  "auth:password-reset": { limit: 5, windowSeconds: 15 * 60 },
  "import:create": { limit: 20, windowSeconds: 60 * 60 },
  "attempt:start": { limit: 60, windowSeconds: 60 * 60 },
  "rating:save": { limit: 60, windowSeconds: 60 * 60 },
  "report:create": { limit: 20, windowSeconds: 60 * 60 },
  "telemetry:error": { limit: 60, windowSeconds: 60 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitScope = keyof typeof RATE_LIMIT_RULES;

export function rateLimitWindowStart(now: Date, windowSeconds: number): Date {
  const windowMs = Math.max(1, Math.floor(windowSeconds)) * 1000;
  return new Date(Math.floor(now.getTime() / windowMs) * windowMs);
}

export function rateLimitKey(
  scope: RateLimitScope,
  subjectHash: string,
  windowStart: Date,
): string {
  return `rl:${scope}:${subjectHash}:${Math.floor(windowStart.getTime() / 1000)}`;
}

export function rateLimitRetryAfterSeconds(
  now: Date,
  windowStart: Date,
  windowSeconds: number,
): number {
  const windowMs = Math.max(1, Math.floor(windowSeconds)) * 1000;
  const endsAt = windowStart.getTime() + windowMs;
  return Math.max(1, Math.ceil((endsAt - now.getTime()) / 1000));
}
