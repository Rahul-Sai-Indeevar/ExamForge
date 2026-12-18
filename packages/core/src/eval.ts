import type { AnswerValue, ParsedQuestion, QuestionType } from "./types";
import { normaliseQuestionNumber } from "./ingestion";

export interface GoldenExpectedQuestion {
  number: string;
  type?: QuestionType;
  answer: AnswerValue;
  promptContains?: string;
  optionLabels?: string[];
}

export interface GoldenCase {
  id: string;
  category: string;
  expected: GoldenExpectedQuestion[];
}

export interface QuestionEvalDetail {
  number: string;
  matched: boolean;
  answerCorrect: boolean;
  optionsCorrect: boolean;
  needsEdit: boolean;
  issue?: string;
}

export interface CaseEvalResult {
  caseId: string;
  category: string;
  expectedCount: number;
  actualCount: number;
  matchedCount: number;
  answerKeyCorrect: number;
  fullyCorrect: number;
  questionRecall: number;
  questionPrecision: number;
  questionF1: number;
  answerKeyAccuracy: number;
  editRateProxy: number;
  details: QuestionEvalDetail[];
}

export interface EvalSummary {
  cases: number;
  expectedQuestions: number;
  actualQuestions: number;
  questionRecall: number;
  questionPrecision: number;
  questionF1: number;
  answerKeyAccuracy: number;
  editRateProxy: number;
  byCategory: Record<
    string,
    {
      cases: number;
      expectedQuestions: number;
      questionF1: number;
      answerKeyAccuracy: number;
      editRateProxy: number;
    }
  >;
}

function normaliseText(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function normaliseAnswer(value: AnswerValue | undefined, type?: QuestionType): string[] {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) {
    return value
      .map((entry) => String(entry).trim().toUpperCase())
      .filter(Boolean)
      .sort();
  }
  if (typeof value === "number") return [String(value)];
  if (typeof value === "boolean") return [value ? "true" : "false"];

  const raw = value.trim();
  if (!raw) return [];
  if (type === "single_choice" || type === "multi_choice" || type === "true_false") {
    return raw
      .split(/\s*(?:[,;&/]|\band\b)\s*/i)
      .map((entry) => entry.trim().toUpperCase())
      .filter(Boolean)
      .sort();
  }
  if (type === "numeric") {
    const numeric = Number(raw.replace(/,/g, ""));
    return Number.isFinite(numeric) ? [String(numeric)] : [normaliseText(raw)];
  }
  return [normaliseText(raw)];
}

function sameAnswer(expected: GoldenExpectedQuestion, actual: ParsedQuestion): boolean {
  const left = normaliseAnswer(expected.answer, expected.type ?? actual.type);
  const right = normaliseAnswer(actual.correctAnswer, expected.type ?? actual.type);
  if (left.length !== right.length) return false;
  return left.every((entry, index) => entry === right[index]);
}

function sameOptions(expected: GoldenExpectedQuestion, actual: ParsedQuestion): boolean {
  const expectedLabels = expected.optionLabels;
  if (!expectedLabels || expectedLabels.length === 0) return true;
  const actualLabels = actual.options.map((option) => option.label.trim().toUpperCase()).sort();
  const wanted = [...expectedLabels].map((label) => label.trim().toUpperCase()).sort();
  return (
    actualLabels.length === wanted.length &&
    actualLabels.every((label, index) => label === wanted[index])
  );
}

export function evaluateCase(golden: GoldenCase, actual: ParsedQuestion[]): CaseEvalResult {
  const actualByNumber = new Map<string, ParsedQuestion>();
  for (const question of actual) {
    actualByNumber.set(normaliseQuestionNumber(question.number), question);
  }

  const details: QuestionEvalDetail[] = golden.expected.map((expected) => {
    const number = normaliseQuestionNumber(expected.number);
    const found = actualByNumber.get(number);

    if (!found) {
      return {
        number: expected.number,
        matched: false,
        answerCorrect: false,
        optionsCorrect: false,
        needsEdit: true,
        issue: "question missing",
      };
    }

    const promptOk = expected.promptContains
      ? normaliseText(found.prompt).includes(normaliseText(expected.promptContains))
      : true;
    const optionsOk = sameOptions(expected, found);
    const answerOk = sameAnswer(expected, found);

    let issue: string | undefined;
    if (!promptOk) issue = "prompt mismatch";
    else if (!optionsOk) issue = "options mismatch";
    else if (!answerOk) issue = "answer mismatch";

    return {
      number: expected.number,
      matched: promptOk,
      answerCorrect: answerOk,
      optionsCorrect: optionsOk,
      needsEdit: !promptOk || !optionsOk || !answerOk,
      issue,
    };
  });

  const expectedCount = golden.expected.length;
  const actualCount = actual.length;
  const matchedCount = details.filter((detail) => detail.matched).length;
  const answerKeyCorrect = details.filter((detail) => detail.answerCorrect).length;
  const fullyCorrect = details.filter((detail) => !detail.needsEdit).length;

  const recall = expectedCount > 0 ? matchedCount / expectedCount : 0;
  const precision = actualCount > 0 ? Math.min(1, matchedCount / actualCount) : 0;
  const f1 = recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0;

  return {
    caseId: golden.id,
    category: golden.category,
    expectedCount,
    actualCount,
    matchedCount,
    answerKeyCorrect,
    fullyCorrect,
    questionRecall: recall,
    questionPrecision: precision,
    questionF1: f1,
    answerKeyAccuracy: expectedCount > 0 ? answerKeyCorrect / expectedCount : 0,
    editRateProxy: expectedCount > 0 ? (expectedCount - fullyCorrect) / expectedCount : 0,
    details,
  };
}

export function aggregateEval(results: CaseEvalResult[]): EvalSummary {
  const totalExpected = results.reduce((sum, result) => sum + result.expectedCount, 0);
  const totalActual = results.reduce((sum, result) => sum + result.actualCount, 0);
  const totalMatched = results.reduce((sum, result) => sum + result.matchedCount, 0);
  const totalAnswers = results.reduce((sum, result) => sum + result.answerKeyCorrect, 0);
  const totalCorrect = results.reduce((sum, result) => sum + result.fullyCorrect, 0);

  const recall = totalExpected > 0 ? totalMatched / totalExpected : 0;
  const precision = totalActual > 0 ? Math.min(1, totalMatched / totalActual) : 0;

  const byCategory: EvalSummary["byCategory"] = {};
  const categories = Array.from(new Set(results.map((result) => result.category)));

  for (const category of categories) {
    const rows = results.filter((result) => result.category === category);
    const expected = rows.reduce((sum, result) => sum + result.expectedCount, 0);
    const actual = rows.reduce((sum, result) => sum + result.actualCount, 0);
    const matched = rows.reduce((sum, result) => sum + result.matchedCount, 0);
    const answers = rows.reduce((sum, result) => sum + result.answerKeyCorrect, 0);
    const correct = rows.reduce((sum, result) => sum + result.fullyCorrect, 0);
    const catRecall = expected > 0 ? matched / expected : 0;
    const catPrecision = actual > 0 ? Math.min(1, matched / actual) : 0;

    byCategory[category] = {
      cases: rows.length,
      expectedQuestions: expected,
      questionF1:
        catRecall + catPrecision > 0
          ? (2 * catRecall * catPrecision) / (catRecall + catPrecision)
          : 0,
      answerKeyAccuracy: expected > 0 ? answers / expected : 0,
      editRateProxy: expected > 0 ? (expected - correct) / expected : 0,
    };
  }

  return {
    cases: results.length,
    expectedQuestions: totalExpected,
    actualQuestions: totalActual,
    questionRecall: recall,
    questionPrecision: precision,
    questionF1: recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0,
    answerKeyAccuracy: totalExpected > 0 ? totalAnswers / totalExpected : 0,
    editRateProxy: totalExpected > 0 ? (totalExpected - totalCorrect) / totalExpected : 0,
    byCategory,
  };
}
