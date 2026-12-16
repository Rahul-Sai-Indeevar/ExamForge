import { round2 } from "./scoring";
import type { BreakdownRow, Difficulty, GradingResult, Question, Section } from "./types";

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

/* -------------------------------------------------------------------------- */
/* Advanced analytics                                                          */
/* -------------------------------------------------------------------------- */

export type PerformanceDimension = "section" | "difficulty" | "topic";

/**
 * Minimal attempt shape needed to build section, difficulty and topic series.
 * The results page passes one attempt; the profile analytics page passes many.
 */
export interface PerformanceAttemptInput {
  graded: Pick<GradingResult, "results">;
  questions: Question[];
  sections?: Section[];
}

export interface PerformanceRow {
  key: string;
  label: string;
  questionCount: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  marks: number;
  maxMarks: number;
  percentage: number;
  accuracy: number;
  timeSpentSeconds: number;
}

const DIFFICULTY_ORDER: Difficulty[] = ["easy", "medium", "hard"];
const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};
const ACTIVITY_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ACTIVITY_BLOCKS = ["00-04", "04-08", "08-12", "12-16", "16-20", "20-24"];
const ACTIVITY_BLOCK_HOURS = 4;

function normaliseLabel(label: string): string {
  return label.trim().toLowerCase() || "unassigned";
}

function percentOf(value: number, total: number): number {
  if (total <= 0) return 0;
  return cleanRound((value / total) * 100);
}

function normaliseDifficulty(value: string | undefined): Difficulty {
  return value === "easy" || value === "hard" ? value : "medium";
}

function performanceLabel(
  question: Question | undefined,
  dimension: PerformanceDimension,
  sectionLabels: Map<string, string>,
): string {
  if (!question) return "Unassigned";
  if (dimension === "difficulty") {
    return DIFFICULTY_LABELS[normaliseDifficulty(question.difficulty)];
  }
  if (dimension === "section") {
    const title = question.sectionId ? sectionLabels.get(question.sectionId) : undefined;
    return title?.trim() || "Unassigned";
  }
  return question.topic?.trim() || "Unassigned";
}

function sortPerformanceRows(rows: PerformanceRow[], dimension: PerformanceDimension) {
  if (dimension === "difficulty") {
    return [...rows].sort((a, b) => {
      const aOrder = DIFFICULTY_ORDER.indexOf(a.key as Difficulty);
      const bOrder = DIFFICULTY_ORDER.indexOf(b.key as Difficulty);
      if (aOrder !== bOrder) return aOrder - bOrder;
      return a.label.localeCompare(b.label);
    });
  }

  return [...rows].sort((a, b) => {
    if (a.percentage !== b.percentage) return b.percentage - a.percentage;
    if (a.questionCount !== b.questionCount) return b.questionCount - a.questionCount;
    return a.label.localeCompare(b.label);
  });
}

/**
 * Aggregate marks, accuracy and time by section, difficulty or topic.
 *
 * Sections and topics are grouped by their normalised display label. That
 * deliberately combines repeated section titles (such as "Section 1") across
 * tests, which is what a profile-level view needs.
 */
export function buildPerformanceRows(
  attempts: PerformanceAttemptInput[],
  dimension: PerformanceDimension,
): PerformanceRow[] {
  const rows = new Map<string, PerformanceRow>();

  for (const attempt of attempts) {
    const questionById = new Map(attempt.questions.map((question) => [question.id, question]));
    const sectionLabels = new Map(
      (attempt.sections ?? []).map((section) => [section.id, section.title] as const),
    );

    for (const result of attempt.graded.results) {
      const question = questionById.get(result.questionId);
      const label = performanceLabel(question, dimension, sectionLabels);
      const key = normaliseLabel(label);
      let row = rows.get(key);

      if (!row) {
        row = {
          key,
          label,
          questionCount: 0,
          correct: 0,
          incorrect: 0,
          unanswered: 0,
          marks: 0,
          maxMarks: 0,
          percentage: 0,
          accuracy: 0,
          timeSpentSeconds: 0,
        };
        rows.set(key, row);
      }

      row.questionCount += 1;
      row.marks += result.awardedMarks;
      row.maxMarks += result.maxMarks;
      row.timeSpentSeconds += Math.max(0, result.timeSpentSeconds);

      if (result.status === "correct") row.correct += 1;
      else if (result.status === "incorrect") row.incorrect += 1;
      else row.unanswered += 1;
    }
  }

  return sortPerformanceRows(
    Array.from(rows.values(), (row) => {
      const attempted = row.correct + row.incorrect;
      return {
        ...row,
        marks: cleanRound(row.marks),
        maxMarks: cleanRound(row.maxMarks),
        percentage: percentOf(row.marks, row.maxMarks),
        accuracy: percentOf(row.correct, attempted),
      };
    }),
    dimension,
  );
}

export function pickStrongestPerformance(
  rows: PerformanceRow[],
  minQuestions = 1,
): PerformanceRow | null {
  const eligible = rows.filter((row) => row.questionCount >= minQuestions);
  if (eligible.length === 0) return null;
  return [...eligible].sort((a, b) => {
    if (a.percentage !== b.percentage) return b.percentage - a.percentage;
    if (a.questionCount !== b.questionCount) return b.questionCount - a.questionCount;
    return a.label.localeCompare(b.label);
  })[0]!;
}

export function pickWeakestPerformance(
  rows: PerformanceRow[],
  minQuestions = 1,
): PerformanceRow | null {
  const eligible = rows.filter((row) => row.questionCount >= minQuestions);
  if (eligible.length === 0) return null;
  return [...eligible].sort((a, b) => {
    if (a.percentage !== b.percentage) return a.percentage - b.percentage;
    if (a.questionCount !== b.questionCount) return b.questionCount - a.questionCount;
    return a.label.localeCompare(b.label);
  })[0]!;
}

export interface ProfileAnalyticsAttempt {
  id: string;
  testId: string;
  testTitle: string;
  startedAt: string | Date;
  durationSeconds: number;
  graded: GradingResult;
  questions: Question[];
  sections: Section[];
}

export interface AnalyticsTimelinePoint {
  id: string;
  testTitle: string;
  startedAt: string;
  percentage: number;
  accuracy: number;
  durationSeconds: number;
}

export interface AnalyticsActivityCell {
  dayIndex: number;
  blockIndex: number;
  attemptCount: number;
  questionCount: number;
  timeSpentSeconds: number;
}

export interface AnalyticsActivity {
  days: string[];
  blocks: string[];
  cells: AnalyticsActivityCell[];
  maxAttempts: number;
  mostActiveDay: string | null;
  mostActiveBlock: string | null;
}

export interface TopicDifficultyCell {
  topicKey: string;
  topic: string;
  difficulty: Difficulty;
  questionCount: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  marks: number;
  maxMarks: number;
  percentage: number;
  accuracy: number;
  timeSpentSeconds: number;
}

export interface TopicDifficultyHeatmap {
  topicKeys: string[];
  topics: string[];
  difficulties: Difficulty[];
  cells: TopicDifficultyCell[];
  maxQuestionCount: number;
}

export interface MostAttemptedTest {
  testId: string;
  title: string;
  attemptCount: number;
  lastAttemptAt: string;
}

export interface ProfileAnalytics {
  attemptCount: number;
  testCount: number;
  totalQuestions: number;
  totalTimeSeconds: number;
  totalMarks: number;
  maxMarks: number;
  averagePercentage: number;
  averageAccuracy: number;
  weightedPercentage: number;
  bestPercentage: number;
  latestPercentage: number;
  totalCorrect: number;
  totalWrong: number;
  totalUnanswered: number;
  lastAttemptAt: string | null;
  sections: PerformanceRow[];
  difficulties: PerformanceRow[];
  topics: PerformanceRow[];
  strongestSection: PerformanceRow | null;
  weakestSection: PerformanceRow | null;
  strongestTopic: PerformanceRow | null;
  weakestTopic: PerformanceRow | null;
  favoriteSection: PerformanceRow | null;
  favoriteTopic: PerformanceRow | null;
  mostAttemptedTest: MostAttemptedTest | null;
  activity: AnalyticsActivity;
  topicDifficulty: TopicDifficultyHeatmap;
  timeline: AnalyticsTimelinePoint[];
}

function toDate(value: string | Date): Date {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

function toIso(value: string | Date): string {
  return toDate(value).toISOString();
}

function pickMostAttempted(rows: PerformanceRow[]): PerformanceRow | null {
  return (
    [...rows].sort((a, b) => {
      if (a.questionCount !== b.questionCount) return b.questionCount - a.questionCount;
      if (a.timeSpentSeconds !== b.timeSpentSeconds) {
        return b.timeSpentSeconds - a.timeSpentSeconds;
      }
      return a.label.localeCompare(b.label);
    })[0] ?? null
  );
}

function buildActivity(attempts: ProfileAnalyticsAttempt[]): AnalyticsActivity {
  const cells: AnalyticsActivityCell[] = [];
  const cellByKey = new Map<string, AnalyticsActivityCell>();

  for (let dayIndex = 0; dayIndex < ACTIVITY_DAYS.length; dayIndex += 1) {
    for (let blockIndex = 0; blockIndex < ACTIVITY_BLOCKS.length; blockIndex += 1) {
      const cell: AnalyticsActivityCell = {
        dayIndex,
        blockIndex,
        attemptCount: 0,
        questionCount: 0,
        timeSpentSeconds: 0,
      };
      cells.push(cell);
      cellByKey.set(`${dayIndex}:${blockIndex}`, cell);
    }
  }

  for (const attempt of attempts) {
    const date = toDate(attempt.startedAt);
    const dayIndex = (date.getUTCDay() + 6) % 7;
    const blockIndex = Math.min(
      ACTIVITY_BLOCKS.length - 1,
      Math.floor(date.getUTCHours() / ACTIVITY_BLOCK_HOURS),
    );
    const cell = cellByKey.get(`${dayIndex}:${blockIndex}`);
    if (!cell) continue;

    cell.attemptCount += 1;
    cell.questionCount += attempt.questions.length;
    cell.timeSpentSeconds += Math.max(0, Math.round(attempt.durationSeconds));
  }

  const dayTotals = ACTIVITY_DAYS.map((_, dayIndex) =>
    cells
      .filter((cell) => cell.dayIndex === dayIndex)
      .reduce((sum, cell) => sum + cell.attemptCount, 0),
  );
  const blockTotals = ACTIVITY_BLOCKS.map((_, blockIndex) =>
    cells
      .filter((cell) => cell.blockIndex === blockIndex)
      .reduce((sum, cell) => sum + cell.attemptCount, 0),
  );
  const maxAttempts = Math.max(0, ...cells.map((cell) => cell.attemptCount));
  const maxDayAttempts = Math.max(0, ...dayTotals);
  const maxBlockAttempts = Math.max(0, ...blockTotals);

  return {
    days: ACTIVITY_DAYS,
    blocks: ACTIVITY_BLOCKS,
    cells,
    maxAttempts,
    mostActiveDay: maxDayAttempts > 0 ? ACTIVITY_DAYS[dayTotals.indexOf(maxDayAttempts)]! : null,
    mostActiveBlock:
      maxBlockAttempts > 0 ? ACTIVITY_BLOCKS[blockTotals.indexOf(maxBlockAttempts)]! : null,
  };
}

function buildTopicDifficulty(
  attempts: ProfileAnalyticsAttempt[],
  topics: PerformanceRow[],
): TopicDifficultyHeatmap {
  const namedTopics = topics.filter((topic) => topic.key !== "unassigned");
  const baseTopics = namedTopics.length > 0 ? namedTopics : topics;
  const selectedTopics = [...baseTopics]
    .sort((a, b) => {
      if (a.questionCount !== b.questionCount) return b.questionCount - a.questionCount;
      if (a.timeSpentSeconds !== b.timeSpentSeconds) {
        return b.timeSpentSeconds - a.timeSpentSeconds;
      }
      return a.label.localeCompare(b.label);
    })
    .slice(0, 8);
  const selectedKeys = new Set(selectedTopics.map((topic) => topic.key));
  const cellByKey = new Map<string, TopicDifficultyCell>();
  const cells: TopicDifficultyCell[] = [];

  for (const topic of selectedTopics) {
    for (const difficulty of DIFFICULTY_ORDER) {
      const cell: TopicDifficultyCell = {
        topicKey: topic.key,
        topic: topic.label,
        difficulty,
        questionCount: 0,
        correct: 0,
        incorrect: 0,
        unanswered: 0,
        marks: 0,
        maxMarks: 0,
        percentage: 0,
        accuracy: 0,
        timeSpentSeconds: 0,
      };
      cellByKey.set(`${topic.key}:${difficulty}`, cell);
      cells.push(cell);
    }
  }

  for (const attempt of attempts) {
    const questionById = new Map(attempt.questions.map((question) => [question.id, question]));

    for (const result of attempt.graded.results) {
      const question = questionById.get(result.questionId);
      const topicLabel = question?.topic?.trim() || "Unassigned";
      const topicKey = normaliseLabel(topicLabel);
      if (!selectedKeys.has(topicKey)) continue;

      const difficulty = normaliseDifficulty(question?.difficulty);
      const cell = cellByKey.get(`${topicKey}:${difficulty}`);
      if (!cell) continue;

      cell.questionCount += 1;
      cell.marks += result.awardedMarks;
      cell.maxMarks += result.maxMarks;
      cell.timeSpentSeconds += Math.max(0, result.timeSpentSeconds);

      if (result.status === "correct") cell.correct += 1;
      else if (result.status === "incorrect") cell.incorrect += 1;
      else cell.unanswered += 1;
    }
  }

  for (const cell of cells) {
    cell.marks = cleanRound(cell.marks);
    cell.maxMarks = cleanRound(cell.maxMarks);
    cell.percentage = percentOf(cell.marks, cell.maxMarks);
    cell.accuracy = percentOf(cell.correct, cell.correct + cell.incorrect);
  }

  return {
    topicKeys: selectedTopics.map((topic) => topic.key),
    topics: selectedTopics.map((topic) => topic.label),
    difficulties: DIFFICULTY_ORDER,
    cells,
    maxQuestionCount: Math.max(0, ...cells.map((cell) => cell.questionCount)),
  };
}

/** Build every profile-level analytics series from graded attempts. Pure. */
export function buildProfileAnalytics(attempts: ProfileAnalyticsAttempt[]): ProfileAnalytics {
  const sections = buildPerformanceRows(attempts, "section");
  const difficulties = buildPerformanceRows(attempts, "difficulty");
  const topics = buildPerformanceRows(attempts, "topic");
  const namedSections = sections.filter((section) => section.key !== "unassigned");
  const namedTopics = topics.filter((topic) => topic.key !== "unassigned");
  const sectionChoices = namedSections.length > 0 ? namedSections : sections;
  const topicChoices = namedTopics.length > 0 ? namedTopics : topics;

  let totalQuestions = 0;
  let totalTimeSeconds = 0;
  let totalMarks = 0;
  let maxMarks = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalUnanswered = 0;
  let percentageSum = 0;
  let bestPercentage: number | null = null;
  let lastAttemptAt: string | null = null;

  const testById = new Map<
    string,
    { testId: string; title: string; attemptCount: number; lastAttemptAt: Date }
  >();

  for (const attempt of attempts) {
    totalQuestions += attempt.questions.length;
    totalTimeSeconds += Math.max(0, Math.round(attempt.durationSeconds));
    totalMarks += attempt.graded.totalMarks;
    maxMarks += attempt.graded.maxMarks;
    totalCorrect += attempt.graded.correctCount;
    totalWrong += attempt.graded.wrongCount;
    totalUnanswered += attempt.graded.unansweredCount;
    percentageSum += attempt.graded.percentage;

    if (bestPercentage === null || attempt.graded.percentage > bestPercentage) {
      bestPercentage = attempt.graded.percentage;
    }

    const startedAt = toDate(attempt.startedAt);
    const startedAtIso = startedAt.toISOString();

    if (lastAttemptAt === null || startedAtIso > lastAttemptAt) lastAttemptAt = startedAtIso;

    const test = testById.get(attempt.testId);
    if (test) {
      test.attemptCount += 1;
      if (startedAt.getTime() > test.lastAttemptAt.getTime()) {
        test.lastAttemptAt = startedAt;
        test.title = attempt.testTitle;
      }
    } else {
      testById.set(attempt.testId, {
        testId: attempt.testId,
        title: attempt.testTitle,
        attemptCount: 1,
        lastAttemptAt: startedAt,
      });
    }
  }

  const timeline = [...attempts]
    .sort((a, b) => toDate(a.startedAt).getTime() - toDate(b.startedAt).getTime())
    .map((attempt) => ({
      id: attempt.id,
      testTitle: attempt.testTitle,
      startedAt: toIso(attempt.startedAt),
      percentage: cleanRound(attempt.graded.percentage),
      accuracy: cleanRound(attempt.graded.accuracy),
      durationSeconds: Math.max(0, Math.round(attempt.durationSeconds)),
    }));
  const latestPercentage = timeline.at(-1)?.percentage ?? 0;

  const mostAttemptedTest =
    [...testById.values()].sort((a, b) => {
      if (a.attemptCount !== b.attemptCount) return b.attemptCount - a.attemptCount;
      return b.lastAttemptAt.getTime() - a.lastAttemptAt.getTime();
    })[0] ?? null;

  return {
    attemptCount: attempts.length,
    testCount: testById.size,
    totalQuestions,
    totalTimeSeconds,
    totalMarks: cleanRound(totalMarks),
    maxMarks: cleanRound(maxMarks),
    averagePercentage: cleanRound(attempts.length > 0 ? percentageSum / attempts.length : 0),
    averageAccuracy: percentOf(totalCorrect, totalCorrect + totalWrong),
    weightedPercentage: percentOf(totalMarks, maxMarks),
    bestPercentage: cleanRound(bestPercentage ?? 0),
    latestPercentage,
    totalCorrect,
    totalWrong,
    totalUnanswered,
    lastAttemptAt,
    sections,
    difficulties,
    topics,
    strongestSection:
      pickStrongestPerformance(sectionChoices, 2) ?? pickStrongestPerformance(sectionChoices),
    weakestSection:
      pickWeakestPerformance(sectionChoices, 2) ?? pickWeakestPerformance(sectionChoices),
    strongestTopic:
      pickStrongestPerformance(topicChoices, 2) ?? pickStrongestPerformance(topicChoices),
    weakestTopic: pickWeakestPerformance(topicChoices, 2) ?? pickWeakestPerformance(topicChoices),
    favoriteSection: pickMostAttempted(sectionChoices),
    favoriteTopic: pickMostAttempted(topicChoices),
    mostAttemptedTest: mostAttemptedTest
      ? {
          testId: mostAttemptedTest.testId,
          title: mostAttemptedTest.title,
          attemptCount: mostAttemptedTest.attemptCount,
          lastAttemptAt: mostAttemptedTest.lastAttemptAt.toISOString(),
        }
      : null,
    activity: buildActivity(attempts),
    topicDifficulty: buildTopicDifficulty(attempts, topics),
    timeline,
  };
}
