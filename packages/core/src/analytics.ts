import { round2 } from "./scoring";
import type { BreakdownRow, GradingResult } from "./types";

/**
 * Topics below this marks percentage are surfaced as weak topics on results.
 * Exported so UI copy and tests share the same definition.
 */
export const WEAK_TOPIC_THRESHOLD = 60;

export type TopicDeltaStatus = "improved" | "regressed" | "unchanged" | "new";

export interface AttemptMetrics {
  totalMarks: number;
  maxMarks: number;
  percentage: number;
  accuracy: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  attemptedCount: number;
  durationSeconds: number;
  topics: BreakdownRow[];
}

export interface MetricDelta {
  current: number;
  baseline: number;
  delta: number;
}

export interface TopicDelta {
  key: string;
  label: string;
  currentPercentage: number;
  baselinePercentage: number | null;
  delta: number | null;
  currentMarks: number;
  currentMaxMarks: number;
  baselineMarks: number | null;
  baselineMaxMarks: number | null;
  currentQuestionCount: number;
  currentCorrect: number;
  currentIncorrect: number;
  currentUnanswered: number;
  status: TopicDeltaStatus;
  isWeak: boolean;
}

export interface AttemptComparison {
  /** Marks delta: current total marks minus baseline total marks. */
  score: MetricDelta;
  percentage: MetricDelta;
  accuracy: MetricDelta;
  /** Seconds delta: negative means the current attempt was faster. */
  time: MetricDelta;
  correct: MetricDelta;
  wrong: MetricDelta;
  skipped: MetricDelta;
  topics: TopicDelta[];
}

function cleanRound(value: number): number {
  const rounded = round2(value);
  return rounded === 0 ? 0 : rounded;
}

function delta(current: number, baseline: number): MetricDelta {
  return {
    current: cleanRound(current),
    baseline: cleanRound(baseline),
    delta: cleanRound(current - baseline),
  };
}

/** Marks percentage for a breakdown row, rounded to two decimals. */
export function rowPercentage(row: Pick<BreakdownRow, "marks" | "maxMarks">): number {
  if (row.maxMarks <= 0) return 0;
  return cleanRound((row.marks / row.maxMarks) * 100);
}

/** Build the comparable snapshot for one graded attempt. */
export function buildAttemptMetrics(
  graded: GradingResult,
  durationSeconds: number | null | undefined,
): AttemptMetrics {
  return {
    totalMarks: cleanRound(graded.totalMarks),
    maxMarks: cleanRound(graded.maxMarks),
    percentage: cleanRound(graded.percentage),
    accuracy: cleanRound(graded.accuracy),
    correctCount: graded.correctCount,
    wrongCount: graded.wrongCount,
    unansweredCount: graded.unansweredCount,
    attemptedCount: graded.attemptedCount,
    durationSeconds: Math.max(0, Math.round(durationSeconds ?? 0)),
    topics: graded.byTopic,
  };
}

/**
 * Per-topic deltas for the topics present in the current attempt, sorted
 * weakest first. Topics without a matching baseline row are marked `new`.
 */
export function compareTopicRows(
  currentRows: BreakdownRow[],
  baselineRows: BreakdownRow[] = [],
): TopicDelta[] {
  const baselineByKey = new Map(baselineRows.map((row) => [row.key, row] as const));

  return currentRows
    .map((currentRow): TopicDelta => {
      const currentPercentage = rowPercentage(currentRow);
      const baselineRow = baselineByKey.get(currentRow.key);
      const baselinePercentage = baselineRow ? rowPercentage(baselineRow) : null;
      const topicDelta =
        baselinePercentage === null ? null : cleanRound(currentPercentage - baselinePercentage);
      const status: TopicDeltaStatus =
        topicDelta === null
          ? "new"
          : topicDelta > 0
            ? "improved"
            : topicDelta < 0
              ? "regressed"
              : "unchanged";

      return {
        key: currentRow.key,
        label: currentRow.label,
        currentPercentage,
        baselinePercentage,
        delta: topicDelta,
        currentMarks: cleanRound(currentRow.marks),
        currentMaxMarks: cleanRound(currentRow.maxMarks),
        baselineMarks: baselineRow ? cleanRound(baselineRow.marks) : null,
        baselineMaxMarks: baselineRow ? cleanRound(baselineRow.maxMarks) : null,
        currentQuestionCount: currentRow.questionCount,
        currentCorrect: currentRow.correct,
        currentIncorrect: currentRow.incorrect,
        currentUnanswered: currentRow.unanswered,
        status,
        isWeak: currentRow.questionCount > 0 && currentPercentage < WEAK_TOPIC_THRESHOLD,
      };
    })
    .sort((a, b) => {
      if (a.currentPercentage !== b.currentPercentage) {
        return a.currentPercentage - b.currentPercentage;
      }
      if (a.currentMarks !== b.currentMarks) return b.currentMarks - a.currentMarks;
      return a.label.localeCompare(b.label);
    });
}

/** Compare the current attempt against a previous or best baseline. */
export function compareAttemptMetrics(
  current: AttemptMetrics,
  baseline: AttemptMetrics,
): AttemptComparison {
  return {
    score: delta(current.totalMarks, baseline.totalMarks),
    percentage: delta(current.percentage, baseline.percentage),
    accuracy: delta(current.accuracy, baseline.accuracy),
    time: delta(current.durationSeconds, baseline.durationSeconds),
    correct: delta(current.correctCount, baseline.correctCount),
    wrong: delta(current.wrongCount, baseline.wrongCount),
    skipped: delta(current.unansweredCount, baseline.unansweredCount),
    topics: compareTopicRows(current.topics, baseline.topics),
  };
}

/**
 * Weak topics are rows with at least one question and marks percentage below
 * the threshold. Sorted lowest percentage first, then by marks weight.
 */
export function findWeakTopics(
  rows: BreakdownRow[],
  threshold = WEAK_TOPIC_THRESHOLD,
): BreakdownRow[] {
  return rows
    .filter((row) => row.questionCount > 0 && rowPercentage(row) < threshold)
    .sort((a, b) => {
      const percentageDiff = rowPercentage(a) - rowPercentage(b);
      if (percentageDiff !== 0) return percentageDiff;
      if (a.maxMarks !== b.maxMarks) return b.maxMarks - a.maxMarks;
      return a.label.localeCompare(b.label);
    });
}
