import { describe, expect, it } from "vitest";
import {
  RATE_LIMIT_RULES,
  rateLimitKey,
  rateLimitRetryAfterSeconds,
  rateLimitWindowStart,
} from "./rate-limit-policy";

describe("rate limit policy", () => {
  const rule = { limit: 5, windowSeconds: 900 };
  const now = new Date("2026-12-20T10:07:30.000Z");

  it("aligns fixed windows to the start of the window", () => {
    const start = rateLimitWindowStart(now, rule.windowSeconds);
    expect(start.toISOString()).toBe("2026-12-20T10:00:00.000Z");
  });

  it("builds stable keys per scope, subject and window", () => {
    const start = rateLimitWindowStart(now, rule.windowSeconds);
    const key = rateLimitKey("auth:password-reset", "abc123", start);
    expect(key).toBe("rl:auth:password-reset:abc123:1797760800");
    expect(key.length).toBeLessThanOrEqual(160);
  });

  it("computes retry seconds until the current window ends", () => {
    const start = rateLimitWindowStart(now, rule.windowSeconds);
    expect(rateLimitRetryAfterSeconds(now, start, rule.windowSeconds)).toBe(450);
  });

  it("never returns a zero retry delay at or past the boundary", () => {
    const start = new Date("2026-12-20T10:00:00.000Z");
    expect(rateLimitRetryAfterSeconds(new Date("2026-12-20T10:15:00.000Z"), start, 900)).toBe(1);
  });

  it("keeps core mutation limits in place", () => {
    expect(RATE_LIMIT_RULES["import:create"].limit).toBeGreaterThan(0);
    expect(RATE_LIMIT_RULES["attempt:start"].limit).toBeGreaterThan(0);
    expect(RATE_LIMIT_RULES["rating:save"].limit).toBeGreaterThan(0);
    expect(RATE_LIMIT_RULES["report:create"].limit).toBeGreaterThan(0);
    expect(RATE_LIMIT_RULES["auth:password-reset"].limit).toBeLessThanOrEqual(5);
  });
});
