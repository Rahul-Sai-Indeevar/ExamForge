import { describe, expect, it } from "vitest";
import { isRetryableParseFailure, retryDelaySeconds } from "./queue-policy";

describe("parse queue retry policy", () => {
  it("uses capped exponential backoff", () => {
    expect(retryDelaySeconds(1)).toBe(15);
    expect(retryDelaySeconds(2)).toBe(30);
    expect(retryDelaySeconds(3)).toBe(60);
    expect(retryDelaySeconds(10)).toBe(300);
  });

  it("retries unexpected failures and transient vision failures", () => {
    expect(isRetryableParseFailure({ attempts: 1, maxAttempts: 3 })).toBe(true);
    expect(isRetryableParseFailure({ code: "ocr_failed", attempts: 1, maxAttempts: 3 })).toBe(true);
  });

  it("does not retry deterministic import errors or exhausted attempts", () => {
    expect(isRetryableParseFailure({ code: "extract_failed", attempts: 1, maxAttempts: 3 })).toBe(
      false,
    );
    expect(isRetryableParseFailure({ code: "vision_required", attempts: 1, maxAttempts: 3 })).toBe(
      false,
    );
    expect(isRetryableParseFailure({ code: "ocr_failed", attempts: 3, maxAttempts: 3 })).toBe(
      false,
    );
    expect(isRetryableParseFailure({ attempts: 3, maxAttempts: 3 })).toBe(false);
  });
});
