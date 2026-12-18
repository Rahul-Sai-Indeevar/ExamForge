/**
 * Shared domain types for ExamForge.
 *
 * Everything here is consumed by the web app, the parser and the scoring
 * engine, so keep it dependency-free and serialisable.
 */

export type QuestionType =
  "single_choice" | "multi_choice" | "true_false" | "numeric" | "short_answer";

export type Difficulty = "easy" | "medium" | "hard";

export interface QuestionOption {
  /** Display label used in the answer key, e.g. "A", "B", "1", "2". */
  label: string;
  text: string;
}

export type AnswerValue = string | string[] | number | boolean;

export interface Question {
  id: string;
  type: QuestionType;
  prompt: string;
  options?: QuestionOption[];
  /**
   * Correct answer representation by type:
   * - single_choice / true_false / short_answer → string (or boolean for true/false)
   * - multi_choice → string[] of option labels
   * - numeric → number
   */
  correctAnswer: AnswerValue;
  explanation?: string;
  topic?: string;
  difficulty?: Difficulty;
  sectionId?: string;
  marks: number;
  negativeMarks?: number;
  /** Absolute tolerance for numeric answers. Defaults to 0. */
  tolerance?: number;
  /** Private storage path for an extracted diagram or figure. */
  imageUrl?: string;
}

export interface Section {
  id: string;
  title: string;
  instructions?: string;
  orderIndex: number;
  durationMinutes?: number;
  marksPerQuestion?: number;
}

export interface TestSettings {
  durationMinutes: number;
  negativeMarking: boolean;
  negativeMarksPerWrong: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  allowReviewBeforeSubmit: boolean;
  revealAnswers: "immediately" | "after_deadline" | "never";
  /** null = unlimited */
  attemptsAllowed: number | null;
  passPercentage: number;
  sectionsEnabled: boolean;
  showTimer: boolean;
}

export interface MarkingScheme {
  totalMarks: number;
  marksPerCorrect: number;
  negativeMarksPerWrong: number;
  partialCreditMultiSelect: boolean;
  numericTolerance: number;
}

export const DEFAULT_TEST_SETTINGS: TestSettings = {
  durationMinutes: 60,
  negativeMarking: false,
  negativeMarksPerWrong: 0,
  shuffleQuestions: false,
  shuffleOptions: false,
  allowReviewBeforeSubmit: true,
  revealAnswers: "immediately",
  attemptsAllowed: null,
  passPercentage: 40,
  sectionsEnabled: false,
  showTimer: true,
};

export const DEFAULT_MARKING_SCHEME: MarkingScheme = {
  totalMarks: 0,
  marksPerCorrect: 1,
  negativeMarksPerWrong: 0,
  partialCreditMultiSelect: false,
  numericTolerance: 0,
};

/**
 * Immutable snapshot stored on every attempt so results stay reproducible
 * even if the source test is edited or deleted later.
 */
export interface AttemptSnapshot {
  testId: string;
  versionId: string;
  title: string;
  questions: Question[];
  sections: Section[];
  settings: TestSettings;
  markingScheme: MarkingScheme;
  capturedAt: string;
}

export interface SubmittedAnswer {
  questionId: string;
  response: AnswerValue | null;
  timeSpentSeconds?: number;
}

export type QuestionStatus = "correct" | "incorrect" | "unanswered";

export interface QuestionResult {
  questionId: string;
  status: QuestionStatus;
  response: AnswerValue | null;
  correctAnswer: AnswerValue;
  awardedMarks: number;
  maxMarks: number;
  timeSpentSeconds: number;
}

export interface BreakdownRow {
  key: string;
  label: string;
  questionCount: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  marks: number;
  maxMarks: number;
}

export interface GradingResult {
  totalMarks: number;
  maxMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  attemptedCount: number;
  accuracy: number;
  results: QuestionResult[];
  bySection: BreakdownRow[];
  byTopic: BreakdownRow[];
  byDifficulty: BreakdownRow[];
  byType: BreakdownRow[];
}

export interface VerificationIssue {
  number: string;
  kind: "answer_mismatch" | "missing_answer" | "option_mismatch" | "question_mismatch";
  severity: "warning" | "error";
  message: string;
  suggestedAnswer?: string;
}

export interface VerificationSummary {
  model: string;
  checked: number;
  discrepancies: number;
  issues: VerificationIssue[];
}

export interface IngestionMetadata {
  mode?: "typed" | "scanned" | "handwritten" | "mixed";
  ocrProvider?: string;
  structureModel?: string;
  verifierModel?: string;
  twoColumnPages?: number;
  tableCount?: number;
  assetCount?: number;
  visualPageCount?: number;
  verification?: VerificationSummary;
}

/** Provenance and request settings for a test generated from a topic prompt. */
export interface AiGenerationMetadata {
  provider: string;
  model: string;
  topics: string;
  requestedDifficulty: "easy" | "medium" | "hard" | "mixed";
  questionStyle: "mcq" | "mixed";
  questionCount: number;
  durationMinutes: number;
  generatedAt: string;
}

/** Output of the PDF ingestion pipeline. */
export interface ParsedQuestion {
  number: string;
  type: QuestionType;
  prompt: string;
  options: QuestionOption[];
  correctLabels: string[];
  /** Normalised answer value (label(s), number or free text). */
  correctAnswer: AnswerValue;
  explanation?: string;
  topic?: string;
  difficulty?: Difficulty;
  marks: number;
  negativeMarks?: number;
  confidence: number;
  sourcePage: number;
  bbox?: [number, number, number, number];
  imageRegion?: [number, number, number, number];
  /** Private storage path for an extracted diagram or figure. */
  imageUrl?: string;
}

export interface ParsedDocument {
  title?: string;
  subject?: string;
  examType?: string;
  durationMinutes?: number;
  questions: ParsedQuestion[];
  warnings: string[];
  meta?: IngestionMetadata;
}
