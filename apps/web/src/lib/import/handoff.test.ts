import { describe, expect, it } from "vitest";
import {
  DEFAULT_INLINE_BUDGET_MS,
  InlineBudgetExceededError,
  ensureInlineBudget,
  isTimeoutError,
  remainingBudgetMs,
  requestTimeoutMs,
  resolveInlineBudgetMs,
} from "./handoff";

describe("inline import handoff budget", () => {
  it("uses a bounded default budget and honors overrides", () => {
    expect(resolveInlineBudgetMs(undefined)).toBe(DEFAULT_INLINE_BUDGET_MS);
    expect(resolveInlineBudgetMs("not-a-number")).toBe(DEFAULT_INLINE_BUDGET_MS);
    expect(resolveInlineBudgetMs("12000")).toBe(12_000);
    expect(resolveInlineBudgetMs("100")).toBe(1_000);
    expect(resolveInlineBudgetMs("999999")).toBe(45_000);
  });

  it("clamps request timeouts to the remaining inline budget", () => {
    expect(requestTimeoutMs(undefined, 90_000)).toBe(90_000);
    expect(requestTimeoutMs(Date.now() + 10_000, 90_000)).toBeLessThanOrEqual(10_000);
    expect(requestTimeoutMs(Date.now() + 60_000, 90_000)).toBeLessThanOrEqual(60_000);
    expect(requestTimeoutMs(Date.now() + 2_000, 90_000)).toBeLessThanOrEqual(2_000);
    expect(remainingBudgetMs(undefined)).toBeUndefined();
  });

  it("throws InlineBudgetExceededError when the budget is spent", () => {
    expect(() => ensureInlineBudget(undefined)).not.toThrow();
    expect(() => ensureInlineBudget(Date.now() + 10_000)).not.toThrow();
    expect(() => ensureInlineBudget(Date.now() - 1)).toThrow(InlineBudgetExceededError);
    expect(() => requestTimeoutMs(Date.now() - 1, 90_000)).toThrow(InlineBudgetExceededError);
  });

  it("detects timeout errors explicitly", () => {
    expect(isTimeoutError(new Error("The operation was aborted due to timeout"))).toBe(true);
    expect(isTimeoutError(new Error("503 UNAVAILABLE"))).toBe(false);
  });
});
