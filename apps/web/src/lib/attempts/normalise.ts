import type { AnswerValue, Question } from "@examforge/core";

/**
 * Validate and cleanse a student response against the snapshot question.
 * `undefined` means the payload is invalid for this question type; `null`
 * means the response is valid but empty (cleared).
 */
export function normaliseResponse(
  question: Question,
  response: unknown,
): AnswerValue | null | undefined {
  if (response === null || response === undefined) return null;

  if (question.type === "multi_choice") {
    if (!Array.isArray(response)) return undefined;
    const labels = question.options?.map((option) => option.label) ?? [];
    const cleaned = Array.from(
      new Set(
        response
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim().toUpperCase())
          .filter((label) => labels.includes(label)),
      ),
    );
    return cleaned.length > 0 ? cleaned : null;
  }

  if (question.type === "numeric") {
    return typeof response === "number" && Number.isFinite(response) ? response : undefined;
  }

  if (question.type === "short_answer") {
    if (typeof response !== "string") return undefined;
    const trimmed = response.trim().slice(0, 500);
    return trimmed.length > 0 ? trimmed : null;
  }

  if (question.type === "single_choice" || question.type === "true_false") {
    if (typeof response !== "string") return undefined;
    const labels = question.options?.map((option) => option.label) ?? [];
    const label = response.trim();
    if (label.length === 0) return null;

    if (labels.length > 0 && !labels.includes(label)) {
      const match = labels.find((optionLabel) => optionLabel.toLowerCase() === label.toLowerCase());
      return match ?? undefined;
    }
    return label;
  }

  return undefined;
}
