import type { ParsedDocument, VerificationIssue, VerificationSummary } from "./types";

/** Below this confidence an imported question must be edited or explicitly confirmed. */
export const REVIEW_CONFIDENCE_THRESHOLD = 0.65;

export interface ReviewGateQuestion {
  key?: string;
  number?: string;
  confidence?: number | null;
}

export interface ReviewGateFinding {
  index: number;
  key?: string;
  number?: string;
  label: string;
  confidence: number;
}

export interface ReviewGateResult {
  threshold: number;
  lowConfidence: ReviewGateFinding[];
  requiresReview: boolean;
}

export function evaluateReviewGate(
  questions: ReviewGateQuestion[],
  threshold = REVIEW_CONFIDENCE_THRESHOLD,
): ReviewGateResult {
  const lowConfidence: ReviewGateFinding[] = [];

  questions.forEach((question, index) => {
    if (typeof question.confidence !== "number") return;
    if (question.confidence >= threshold) return;

    const number = question.number?.trim();
    lowConfidence.push({
      index,
      key: question.key,
      number,
      label: number ? `Question ${number}` : `Question ${index + 1}`,
      confidence: question.confidence,
    });
  });

  return {
    threshold,
    lowConfidence,
    requiresReview: lowConfidence.length > 0,
  };
}

export function reviewGateError(
  questions: ReviewGateQuestion[],
  threshold = REVIEW_CONFIDENCE_THRESHOLD,
): string | null {
  const gate = evaluateReviewGate(questions, threshold);
  if (!gate.requiresReview) return null;

  const labels = gate.lowConfidence.slice(0, 5).map((finding) => finding.label);
  const suffix = gate.lowConfidence.length > 5 ? ` and ${gate.lowConfidence.length - 5} more` : "";
  return `${gate.lowConfidence.length} low-confidence question${gate.lowConfidence.length === 1 ? "" : "s"} still need review (${labels.join(", ")}${suffix}). Edit or confirm each one before publishing.`;
}

export function normaliseQuestionNumber(value: string | number): string {
  const text = String(value).trim();
  const numeric = Number(text);
  return Number.isFinite(numeric) && Number.isInteger(numeric)
    ? String(numeric)
    : text.toLowerCase();
}

function issueWarning(issue: VerificationIssue): string {
  const prefix = `Verification (Q${normaliseQuestionNumber(issue.number)}):`;
  const suggestion = issue.suggestedAnswer?.trim()
    ? ` Verifier suggests "${issue.suggestedAnswer.trim()}" - confirm before publishing.`
    : "";
  return `${prefix} ${issue.message}${suggestion}`;
}

/**
 * Apply a second-model verification report conservatively.
 *
 * Discrepancies never silently overwrite the answer key. They lower the
 * question confidence below the review gate and add a visible warning so a
 * human has to confirm the answer before publishing.
 */
export function mergeVerification(
  document: ParsedDocument,
  verification: VerificationSummary,
): ParsedDocument {
  const issuesByNumber = new Map<string, VerificationIssue[]>();

  for (const issue of verification.issues) {
    const number = normaliseQuestionNumber(issue.number);
    const list = issuesByNumber.get(number) ?? [];
    list.push(issue);
    issuesByNumber.set(number, list);
  }

  const warnings = [...document.warnings];
  const seenWarnings = new Set(warnings);

  for (const issue of verification.issues) {
    const warning = issueWarning(issue);
    if (!seenWarnings.has(warning)) {
      warnings.push(warning);
      seenWarnings.add(warning);
    }
  }

  const questions = document.questions.map((question) => {
    const issues = issuesByNumber.get(normaliseQuestionNumber(question.number));
    if (!issues || issues.length === 0) return question;

    const strongest = issues.some((issue) => issue.severity === "error") ? 0.4 : 0.58;
    return {
      ...question,
      confidence: Number(Math.max(0.1, Math.min(question.confidence, strongest)).toFixed(2)),
    };
  });

  return {
    ...document,
    questions,
    warnings,
    meta: {
      ...document.meta,
      verification,
    },
  };
}
