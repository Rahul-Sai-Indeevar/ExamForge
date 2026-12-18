import { describe, expect, it } from "vitest";
import {
  DEFAULT_GENERATION_DAILY_LIMIT,
  generationQuotaKey,
  generationQuotaResetsAt,
  resolveGenerationDailyLimit,
  utcDayStart,
} from "./quota-policy";

describe("generation quota policy", () => {
  it("defaults to five generations per day and clamps overrides", () => {
    expect(resolveGenerationDailyLimit(undefined)).toBe(DEFAULT_GENERATION_DAILY_LIMIT);
    expect(resolveGenerationDailyLimit("")).toBe(5);
    expect(resolveGenerationDailyLimit("not-a-number")).toBe(5);
    expect(resolveGenerationDailyLimit("0")).toBe(1);
    expect(resolveGenerationDailyLimit("3")).toBe(3);
    expect(resolveGenerationDailyLimit("1000")).toBe(100);
  });

  it("uses one stable UTC-day key per user and rolls over at midnight UTC", () => {
    const late = new Date("2026-12-18T23:59:59.000Z");
    const early = new Date("2026-12-18T00:00:00.000Z");
    const nextDay = new Date("2026-12-19T00:00:00.000Z");

    expect(generationQuotaKey("user-1", late)).toBe("generate:daily:user-1:2026-12-18");
    expect(generationQuotaKey("user-1", early)).toBe(generationQuotaKey("user-1", late));
    expect(generationQuotaKey("user-1", nextDay)).toBe("generate:daily:user-1:2026-12-19");
    expect(generationQuotaKey("user-2", late)).toBe("generate:daily:user-2:2026-12-18");
  });

  it("reports reset at the next UTC midnight", () => {
    const now = new Date("2026-12-18T15:30:00.000Z");
    expect(utcDayStart(now).toISOString()).toBe("2026-12-18T00:00:00.000Z");
    expect(generationQuotaResetsAt(now).toISOString()).toBe("2026-12-19T00:00:00.000Z");
  });
});
