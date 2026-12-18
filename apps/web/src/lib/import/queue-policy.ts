/** Retry policy for the durable parse-job queue. Kept dependency-free for unit tests. */

export const RETRYABLE_IMPORT_ERROR_CODES = new Set(["ocr_failed"]);

/** Exponential backoff in seconds, capped at five minutes. */
export function retryDelaySeconds(attempt: number): number {
  return Math.min(300, 15 * 2 ** Math.max(0, attempt - 1));
}

export interface ParseFailurePolicyInput {
  /** Set for ImportError codes; undefined for unexpected (generic) failures. */
  code?: string;
  attempts: number;
  maxAttempts: number;
}

export function isRetryableParseFailure(input: ParseFailurePolicyInput): boolean {
  if (input.attempts >= input.maxAttempts) return false;
  if (input.code === undefined) return true;
  return RETRYABLE_IMPORT_ERROR_CODES.has(input.code);
}
