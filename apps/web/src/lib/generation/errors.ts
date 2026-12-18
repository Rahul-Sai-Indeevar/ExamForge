export type GenerationErrorCode =
  "not_configured" | "timeout" | "rate_limited" | "unavailable" | "invalid_response";

export class GenerationError extends Error {
  readonly code: GenerationErrorCode;

  constructor(code: GenerationErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "GenerationError";
    this.code = code;
  }
}

export function generationErrorCode(error: unknown): GenerationErrorCode {
  return error instanceof GenerationError ? error.code : "unavailable";
}
