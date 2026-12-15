import type {
  AnswerValue,
  BreakdownRow,
  GradingResult,
  Question,
  QuestionResult,
  QuestionStatus,
  SubmittedAnswer,
} from "./types";

export const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export interface GradeAttemptInput {
  questions: Question[];
  answers: SubmittedAnswer[];
  /** Award proportional credit for partly-correct multi-select answers. */
  partialCreditMultiSelect?: boolean;
  /** Global numeric tolerance, applied when a question has no own tolerance. */
  numericTolerance?: number;
}

export function isEmptyResponse(response: AnswerValue | null | undefined): boolean {
  if (response === null || response === undefined) return true;
  if (typeof response === "string") return response.trim().length === 0;
  if (Array.isArray(response)) return response.length === 0;
  return false;
}

function toScalar(value: AnswerValue | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.length === 1 ? String(value[0]).trim() : null;
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value).trim();
}

function normaliseText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function normaliseChoiceSet(value: AnswerValue | null | undefined): Set<string> {
  const list = Array.isArray(value) ? value : value === null || value === undefined ? [] : [value];
  return new Set(
    list
      .filter((item) => item !== null && item !== undefined)
      .map((item) => String(item).trim().toUpperCase())
      .filter((item) => item.length > 0),
  );
}

function toNumber(value: AnswerValue | null | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[,\s]/g, "");
  if (cleaned.length === 0) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function isCorrect(question: Question, response: AnswerValue, tolerance: number): boolean {
  switch (question.type) {
    case "multi_choice": {
      const expected = normaliseChoiceSet(question.correctAnswer);
      const actual = normaliseChoiceSet(response);
      if (expected.size === 0 || actual.size !== expected.size) return false;
      for (const label of actual) {
        if (!expected.has(label)) return false;
      }
      return true;
    }
    case "numeric": {
      const expected = toNumber(question.correctAnswer);
      const actual = toNumber(response);
      if (expected === null || actual === null) return false;
      return Math.abs(expected - actual) <= tolerance + Number.EPSILON;
    }
    case "short_answer": {
      const expected = toScalar(question.correctAnswer);
      const actual = toScalar(response);
      if (expected === null || actual === null) return false;
      return normaliseText(expected) === normaliseText(actual);
    }
    case "single_choice":
    case "true_false": {
      const expected = toScalar(question.correctAnswer);
      const actual = toScalar(response);
      if (expected === null || actual === null) return false;
      return normaliseText(expected) === normaliseText(actual);
    }
    default:
      return false;
  }
}

/** Proportional credit for multi-select: (correct picks − wrong picks) / correct count. */
function partialMultiSelectCredit(question: Question, response: AnswerValue): number {
  const expected = normaliseChoiceSet(question.correctAnswer);
  if (expected.size === 0) return 0;

  const actual = normaliseChoiceSet(response);
  let correctPicks = 0;
  let wrongPicks = 0;

  for (const label of actual) {
    if (expected.has(label)) correctPicks += 1;
    else wrongPicks += 1;
  }

  const ratio = (correctPicks - wrongPicks) / expected.size;
  return round2(Math.min(Math.max(ratio, 0), 1) * question.marks);
}

function gradeQuestion(
  question: Question,
  response: AnswerValue | null,
  options: { partialCreditMultiSelect: boolean; numericTolerance: number },
): { status: QuestionStatus; awardedMarks: number } {
  if (isEmptyResponse(response)) {
    return { status: "unanswered", awardedMarks: 0 };
  }

  const tolerance = question.tolerance ?? options.numericTolerance;
  const correct = isCorrect(question, response as AnswerValue, tolerance);

  if (correct) {
    return { status: "correct", awardedMarks: round2(question.marks) };
  }

  if (question.type === "multi_choice" && options.partialCreditMultiSelect) {
    return {
      status: "incorrect",
      awardedMarks: partialMultiSelectCredit(question, response as AnswerValue),
    };
  }

  return {
    status: "incorrect",
    awardedMarks: round2(-Math.abs(question.negativeMarks ?? 0)),
  };
}

function buildBreakdown(
  results: QuestionResult[],
  questionById: Map<string, Question>,
  pick: (question: Question) => string | undefined,
): BreakdownRow[] {
  const rows = new Map<string, BreakdownRow>();

  for (const result of results) {
    const question = questionById.get(result.questionId);
    const key = (question ? pick(question) : undefined)?.trim() || "unassigned";
    let row = rows.get(key);

    if (!row) {
      row = {
        key,
        label: key,
        questionCount: 0,
        correct: 0,
        incorrect: 0,
        unanswered: 0,
        marks: 0,
        maxMarks: 0,
      };
      rows.set(key, row);
    }

    row.questionCount += 1;
    row.maxMarks += result.maxMarks;
    row.marks += result.awardedMarks;

    if (result.status === "correct") row.correct += 1;
    else if (result.status === "incorrect") row.incorrect += 1;
    else row.unanswered += 1;
  }

  return Array.from(rows.values(), (row) => ({
    ...row,
    marks: round2(row.marks),
    maxMarks: round2(row.maxMarks),
  }));
}

/**
 * Grade an attempt. Pure and deterministic: the server uses this for the
 * authoritative score and the client uses it for a live preview.
 */
export function gradeAttempt(input: GradeAttemptInput): GradingResult {
  const { questions, answers } = input;
  const partialCreditMultiSelect = input.partialCreditMultiSelect ?? false;
  const numericTolerance = input.numericTolerance ?? 0;

  const answerByQuestion = new Map<string, SubmittedAnswer>();
  for (const answer of answers) {
    answerByQuestion.set(answer.questionId, answer);
  }

  const questionById = new Map<string, Question>();
  for (const question of questions) {
    questionById.set(question.id, question);
  }

  const results: QuestionResult[] = [];
  let totalMarks = 0;
  let maxMarks = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  for (const question of questions) {
    const answer = answerByQuestion.get(question.id);
    const response = answer?.response ?? null;
    const { status, awardedMarks } = gradeQuestion(question, response, {
      partialCreditMultiSelect,
      numericTolerance,
    });

    totalMarks += awardedMarks;
    maxMarks += question.marks;

    if (status === "correct") correctCount += 1;
    else if (status === "incorrect") wrongCount += 1;
    else unansweredCount += 1;

    results.push({
      questionId: question.id,
      status,
      response,
      correctAnswer: question.correctAnswer,
      awardedMarks,
      maxMarks: round2(question.marks),
      timeSpentSeconds: answer?.timeSpentSeconds ?? 0,
    });
  }

  const attemptedCount = correctCount + wrongCount;
  const percentage = maxMarks > 0 ? (totalMarks / maxMarks) * 100 : 0;
  const accuracy = attemptedCount > 0 ? (correctCount / attemptedCount) * 100 : 0;

  return {
    totalMarks: round2(totalMarks),
    maxMarks: round2(maxMarks),
    percentage: round2(percentage),
    correctCount,
    wrongCount,
    unansweredCount,
    attemptedCount,
    accuracy: round2(accuracy),
    results,
    bySection: buildBreakdown(results, questionById, (q) => q.sectionId),
    byTopic: buildBreakdown(results, questionById, (q) => q.topic),
    byDifficulty: buildBreakdown(results, questionById, (q) => q.difficulty),
    byType: buildBreakdown(results, questionById, (q) => q.type),
  };
}
