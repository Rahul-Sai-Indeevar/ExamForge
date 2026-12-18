/**
 * Inline import budget helpers. Keeps fast text-layer imports synchronous while
 * handing slow/scanned work to the durable parse-job queue before the serverless
 * function limit is reached.
 */

export const DEFAULT_INLINE_BUDGET_MS = 35_000;
export const MIN_INLINE_BUDGET_MS = 1_000;
export const MAX_INLINE_BUDGET_MS = 45_000;
export const INLINE_BUDGET_RESERVE_MS = 750;

export class InlineBudgetExceededError extends Error {
  readonly code = "inline_budget_exceeded";

  constructor(message = "The inline import time budget was reached.") {
    super(message);
    this.name = "InlineBudgetExceededError";
  }
}

export function resolveInlineBudgetMs(
  raw: string | undefined = process.env.IMPORT_INLINE_BUDGET_MS,
): number {
  const parsed = raw ? Number(raw) : Number.NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_INLINE_BUDGET_MS;
  return Math.max(MIN_INLINE_BUDGET_MS, Math.min(MAX_INLINE_BUDGET_MS, Math.round(parsed)));
}

export function remainingBudgetMs(
  deadlineAt: number | undefined,
  now: number = Date.now(),
): number | undefined {
  if (deadlineAt === undefined) return undefined;
  return Math.max(0, deadlineAt - now);
}

export function ensureInlineBudget(
  deadlineAt: number | undefined,
  reserveMs: number = INLINE_BUDGET_RESERVE_MS,
): void {
  const remaining = remainingBudgetMs(deadlineAt);
  if (remaining !== undefined && remaining <= reserveMs) {
    throw new InlineBudgetExceededError();
  }
}

export function requestTimeoutMs(deadlineAt: number | undefined, maxTimeoutMs: number): number {
  const remaining = remainingBudgetMs(deadlineAt);
  if (remaining === undefined) return maxTimeoutMs;
  if (remaining <= 500) throw new InlineBudgetExceededError();
  return Math.max(500, Math.min(maxTimeoutMs, Math.floor(remaining)));
}

export function isTimeoutError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /\b(?:timeout|timed out|deadline exceeded|aborted|ETIMEDOUT|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT)\b/i.test(
    text,
  );
}
