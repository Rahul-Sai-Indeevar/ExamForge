import "server-only";

import { DEFAULT_TEST_SETTINGS, type IngestionMetadata, type TestSettings } from "@examforge/core";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import {
  answers,
  attemptEvents,
  attempts,
  getDb,
  parseJobs,
  questions,
  sections,
  testVersions,
  tests,
} from "@examforge/db";

export type TestRow = typeof tests.$inferSelect;
export type VersionRow = typeof testVersions.$inferSelect;
export type SectionRow = typeof sections.$inferSelect;
export type QuestionRow = typeof questions.$inferSelect;
export type AttemptRow = typeof attempts.$inferSelect;
export type AnswerRow = typeof answers.$inferSelect;
export type AttemptEventRow = typeof attemptEvents.$inferSelect;
export type ParseJobRow = typeof parseJobs.$inferSelect;

export async function getOwnedTest(testId: string, userId: string): Promise<TestRow | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(tests)
    .where(and(eq(tests.id, testId), eq(tests.ownerId, userId), isNull(tests.deletedAt)))
    .limit(1);

  return row ?? null;
}

export async function getTestById(testId: string): Promise<TestRow | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(tests)
    .where(and(eq(tests.id, testId), isNull(tests.deletedAt)))
    .limit(1);

  return row ?? null;
}

export async function getDraftVersion(testId: string): Promise<VersionRow | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(testVersions)
    .where(and(eq(testVersions.testId, testId), isNull(testVersions.publishedAt)))
    .orderBy(desc(testVersions.version))
    .limit(1);

  return row ?? null;
}

export async function getLatestPublishedVersion(testId: string): Promise<VersionRow | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(testVersions)
    .where(and(eq(testVersions.testId, testId), isNotNull(testVersions.publishedAt)))
    .orderBy(desc(testVersions.version))
    .limit(1);

  return row ?? null;
}

export async function getVersionById(versionId: string): Promise<VersionRow | null> {
  const db = getDb();
  const [row] = await db.select().from(testVersions).where(eq(testVersions.id, versionId)).limit(1);

  return row ?? null;
}

export interface PublishedVersionSummary {
  id: string;
  version: number;
  title: string;
  publishedAt: Date | null;
}

export async function listPublishedTestVersions(
  testId: string,
): Promise<PublishedVersionSummary[]> {
  const db = getDb();
  return db
    .select({
      id: testVersions.id,
      version: testVersions.version,
      title: testVersions.title,
      publishedAt: testVersions.publishedAt,
    })
    .from(testVersions)
    .where(and(eq(testVersions.testId, testId), isNotNull(testVersions.publishedAt)))
    .orderBy(desc(testVersions.version));
}

export interface VersionContent {
  sections: SectionRow[];
  questions: QuestionRow[];
}

export async function getVersionContent(versionId: string): Promise<VersionContent> {
  const db = getDb();

  const [sectionRows, questionRows] = await Promise.all([
    db
      .select()
      .from(sections)
      .where(eq(sections.versionId, versionId))
      .orderBy(asc(sections.orderIndex)),
    db
      .select()
      .from(questions)
      .where(eq(questions.versionId, versionId))
      .orderBy(asc(questions.orderIndex)),
  ]);

  return { sections: sectionRows, questions: questionRows };
}

export interface EditableTestData {
  test: TestRow;
  draft: VersionRow | null;
  published: VersionRow | null;
  sections: SectionRow[];
  questions: QuestionRow[];
  importWarnings: string[];
  importMeta: IngestionMetadata | null;
}

export async function getEditableTestData(
  testId: string,
  userId: string,
): Promise<EditableTestData | null> {
  const test = await getOwnedTest(testId, userId);
  if (!test) return null;

  const [draft, published] = await Promise.all([
    getDraftVersion(testId),
    getLatestPublishedVersion(testId),
  ]);

  const content = draft ? await getVersionContent(draft.id) : { sections: [], questions: [] };

  const db = getDb();
  const [job] = await db
    .select({ extracted: parseJobs.extracted })
    .from(parseJobs)
    .where(and(eq(parseJobs.testId, testId), eq(parseJobs.userId, userId)))
    .orderBy(desc(parseJobs.createdAt))
    .limit(1);

  return {
    test,
    draft,
    published,
    sections: content.sections,
    questions: content.questions,
    importWarnings: job?.extracted?.warnings ?? [],
    importMeta: job?.extracted?.meta ?? null,
  };
}

export interface OwnedTestSummary {
  id: string;
  slug: string;
  title: string;
  status: TestRow["status"];
  visibility: TestRow["visibility"];
  examType: string | null;
  subject: string | null;
  settings: TestSettings;
  aiGenerated: boolean;
  updatedAt: Date;
  publishedAt: Date | null;
  questionCount: number;
  attemptCount: number;
  bestPercentage: number | null;
  hasDraft: boolean;
}

export async function listOwnedTests(userId: string): Promise<OwnedTestSummary[]> {
  const db = getDb();
  const testRows = await db
    .select()
    .from(tests)
    .where(and(eq(tests.ownerId, userId), isNull(tests.deletedAt)))
    .orderBy(desc(tests.updatedAt));

  if (testRows.length === 0) return [];

  const testIds = testRows.map((row) => row.id);
  const versionRows = await db
    .select({
      id: testVersions.id,
      testId: testVersions.testId,
      version: testVersions.version,
      publishedAt: testVersions.publishedAt,
    })
    .from(testVersions)
    .where(inArray(testVersions.testId, testIds));

  const versionIds = versionRows.map((row) => row.id);

  const [questionCounts, attemptCounts, bestScores] = await Promise.all([
    versionIds.length > 0
      ? db
          .select({ versionId: questions.versionId, value: count() })
          .from(questions)
          .where(inArray(questions.versionId, versionIds))
          .groupBy(questions.versionId)
      : Promise.resolve([]),
    db
      .select({ testId: attempts.testId, value: count() })
      .from(attempts)
      .where(and(eq(attempts.userId, userId), inArray(attempts.testId, testIds)))
      .groupBy(attempts.testId),
    db
      .select({
        testId: attempts.testId,
        value: sql<number>`coalesce(max(case when ${attempts.maxScore} > 0 then (${attempts.score} / ${attempts.maxScore}) * 100 else 0 end), 0)`,
      })
      .from(attempts)
      .where(
        and(
          eq(attempts.userId, userId),
          inArray(attempts.testId, testIds),
          inArray(attempts.status, ["graded", "submitted"]),
        ),
      )
      .groupBy(attempts.testId),
  ]);

  const questionCountByVersion = new Map(
    questionCounts.map((row) => [row.versionId, row.value] as const),
  );
  const attemptCountByTest = new Map(attemptCounts.map((row) => [row.testId, row.value] as const));
  const bestByTest = new Map(bestScores.map((row) => [row.testId, Number(row.value)] as const));

  const versionsByTest = new Map<string, typeof versionRows>();
  for (const version of versionRows) {
    const list = versionsByTest.get(version.testId) ?? [];
    list.push(version);
    versionsByTest.set(version.testId, list);
  }

  return testRows.map((test) => {
    const versions = versionsByTest.get(test.id) ?? [];
    const latestPublished = versions
      .filter((version) => version.publishedAt !== null)
      .sort((a, b) => b.version - a.version)[0];
    const draft = versions.find((version) => version.publishedAt === null);
    const displayVersion = draft ?? latestPublished;
    const best = bestByTest.get(test.id);

    return {
      id: test.id,
      slug: test.slug,
      title: test.title,
      status: test.status,
      visibility: test.visibility,
      examType: test.examType,
      subject: test.subject,
      settings: test.settings,
      aiGenerated: test.aiGenerated,
      updatedAt: test.updatedAt,
      publishedAt: test.publishedAt,
      questionCount: displayVersion ? (questionCountByVersion.get(displayVersion.id) ?? 0) : 0,
      attemptCount: attemptCountByTest.get(test.id) ?? 0,
      bestPercentage: best === undefined ? null : Math.round(best * 100) / 100,
      hasDraft: Boolean(draft),
    };
  });
}

export interface AttemptSummary {
  id: string;
  testId: string;
  testTitle: string;
  status: AttemptRow["status"];
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  durationSeconds: number | null;
  integrityFlags: string[];
  startedAt: Date;
  submittedAt: Date | null;
}

export type AttemptHistoryStatus = "graded" | "in_progress" | "expired" | "submitted";
export type AttemptHistorySort = "recent" | "oldest" | "best" | "worst";

export interface AttemptHistoryFilters {
  testId?: string;
  status?: AttemptHistoryStatus;
  sort?: AttemptHistorySort;
}

interface AttemptSummaryRow {
  id: string;
  testId: string;
  testTitle: string;
  status: AttemptRow["status"];
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  durationSeconds: number | null;
  integrityFlags: string[];
  startedAt: Date;
  submittedAt: Date | null;
}

function mapAttemptSummary(row: AttemptSummaryRow): AttemptSummary {
  return {
    ...row,
    percentage: row.maxScore > 0 ? Math.round((row.score / row.maxScore) * 10000) / 100 : 0,
  };
}

export async function listAttemptsForUser(
  userId: string,
  filters: AttemptHistoryFilters = {},
): Promise<AttemptSummary[]> {
  const db = getDb();
  const conditions = [eq(attempts.userId, userId)];
  if (filters.testId) conditions.push(eq(attempts.testId, filters.testId));
  if (filters.status) conditions.push(eq(attempts.status, filters.status));

  const percentage = sql`case when ${attempts.maxScore} > 0 then ${attempts.score} / ${attempts.maxScore} else 0 end`;
  const orderBy = (() => {
    switch (filters.sort) {
      case "oldest":
        return [asc(attempts.startedAt)];
      case "best":
        return [desc(percentage), desc(attempts.startedAt)];
      case "worst":
        return [asc(percentage), desc(attempts.startedAt)];
      default:
        return [desc(attempts.startedAt)];
    }
  })();

  const rows = await db
    .select({
      id: attempts.id,
      testId: attempts.testId,
      testTitle: tests.title,
      status: attempts.status,
      score: attempts.score,
      maxScore: attempts.maxScore,
      correctCount: attempts.correctCount,
      wrongCount: attempts.wrongCount,
      unansweredCount: attempts.unansweredCount,
      durationSeconds: attempts.durationSeconds,
      integrityFlags: attempts.integrityFlags,
      startedAt: attempts.startedAt,
      submittedAt: attempts.submittedAt,
    })
    .from(attempts)
    .innerJoin(tests, eq(tests.id, attempts.testId))
    .where(and(...conditions))
    .orderBy(...orderBy)
    .limit(100);

  return rows.map(mapAttemptSummary);
}

/** Tests that appear in the user's attempt history, for filter options. */
export async function listAttemptTestsForUser(
  userId: string,
): Promise<{ id: string; title: string }[]> {
  const db = getDb();
  return db
    .selectDistinct({ id: attempts.testId, title: tests.title })
    .from(attempts)
    .innerJoin(tests, eq(tests.id, attempts.testId))
    .where(eq(attempts.userId, userId))
    .orderBy(asc(tests.title), asc(attempts.testId));
}

/**
 * All graded attempts for one test, oldest first. Used to pick the previous
 * and personal-best baselines for a results comparison.
 */
export async function listGradedAttemptSummariesForTest(
  userId: string,
  testId: string,
): Promise<AttemptSummary[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: attempts.id,
      testId: attempts.testId,
      testTitle: tests.title,
      status: attempts.status,
      score: attempts.score,
      maxScore: attempts.maxScore,
      correctCount: attempts.correctCount,
      wrongCount: attempts.wrongCount,
      unansweredCount: attempts.unansweredCount,
      durationSeconds: attempts.durationSeconds,
      integrityFlags: attempts.integrityFlags,
      startedAt: attempts.startedAt,
      submittedAt: attempts.submittedAt,
    })
    .from(attempts)
    .innerJoin(tests, eq(tests.id, attempts.testId))
    .where(
      and(
        eq(attempts.userId, userId),
        eq(attempts.testId, testId),
        inArray(attempts.status, ["graded", "submitted"]),
      ),
    )
    .orderBy(asc(attempts.startedAt));

  return rows.map(mapAttemptSummary);
}

export interface TakePageData {
  test: TestRow;
  version: VersionRow;
  settings: TestSettings;
  questionCount: number;
  sectionCount: number;
  attemptsUsed: number;
  bestPercentage: number | null;
  inProgressAttemptId: string | null;
}

export async function getTakePageData(
  slug: string,
  userId: string | null,
): Promise<TakePageData | null> {
  const db = getDb();
  const [test] = await db
    .select()
    .from(tests)
    .where(and(eq(tests.slug, slug), isNull(tests.deletedAt)))
    .limit(1);

  if (!test) return null;

  const isOwner = userId !== null && test.ownerId === userId;
  if (test.status !== "published" && !isOwner) return null;
  if (test.visibility === "private" && !isOwner) return null;
  if (!isOwner && test.rightsAttestedAt === null) return null;

  const version = await getLatestPublishedVersion(test.id);
  if (!version) return null;

  const content = await getVersionContent(version.id);

  let attemptsUsed = 0;
  let bestPercentage: number | null = null;
  let inProgressAttemptId: string | null = null;

  if (userId) {
    const [usedRow] = await db
      .select({ value: count() })
      .from(attempts)
      .where(
        and(
          eq(attempts.userId, userId),
          eq(attempts.testId, test.id),
          inArray(attempts.status, ["graded", "submitted", "expired"]),
        ),
      );

    attemptsUsed = usedRow?.value ?? 0;

    const [bestRow] = await db
      .select({
        value: sql<number>`coalesce(max(case when ${attempts.maxScore} > 0 then (${attempts.score} / ${attempts.maxScore}) * 100 else 0 end), 0)`,
      })
      .from(attempts)
      .where(
        and(
          eq(attempts.userId, userId),
          eq(attempts.testId, test.id),
          inArray(attempts.status, ["graded", "submitted"]),
        ),
      );

    if (bestRow) bestPercentage = Math.round(Number(bestRow.value) * 100) / 100;

    const [inProgress] = await db
      .select({ id: attempts.id })
      .from(attempts)
      .where(
        and(
          eq(attempts.userId, userId),
          eq(attempts.testId, test.id),
          eq(attempts.status, "in_progress"),
        ),
      )
      .orderBy(desc(attempts.startedAt))
      .limit(1);

    if (inProgress) inProgressAttemptId = inProgress.id;
  }

  return {
    test,
    version,
    settings: { ...DEFAULT_TEST_SETTINGS, ...version.settings },
    questionCount: content.questions.length,
    sectionCount: content.sections.length,
    attemptsUsed,
    bestPercentage,
    inProgressAttemptId,
  };
}

export async function getAttemptForUser(
  attemptId: string,
  userId: string,
): Promise<AttemptRow | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
    .limit(1);

  return row ?? null;
}

export async function getAnswersForAttempt(attemptId: string): Promise<AnswerRow[]> {
  const db = getDb();
  return db.select().from(answers).where(eq(answers.attemptId, attemptId));
}

export async function getAttemptEvents(attemptId: string): Promise<AttemptEventRow[]> {
  const db = getDb();
  return db
    .select()
    .from(attemptEvents)
    .where(eq(attemptEvents.attemptId, attemptId))
    .orderBy(asc(attemptEvents.createdAt));
}

export interface ImportJobSummary {
  id: string;
  fileName: string;
  status: ParseJobRow["status"];
  stage: string;
  progress: number;
  pageCount: number | null;
  error: string | null;
  testId: string | null;
  createdAt: Date;
}

export async function listRecentParseJobs(userId: string): Promise<ImportJobSummary[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: parseJobs.id,
      fileName: parseJobs.fileName,
      status: parseJobs.status,
      stage: parseJobs.stage,
      progress: parseJobs.progress,
      pageCount: parseJobs.pageCount,
      error: parseJobs.error,
      testId: parseJobs.testId,
      createdAt: parseJobs.createdAt,
    })
    .from(parseJobs)
    .where(eq(parseJobs.userId, userId))
    .orderBy(desc(parseJobs.createdAt))
    .limit(20);

  return rows;
}

export interface AttemptTestSummary {
  id: string;
  title: string;
  slug: string;
  attempts: AttemptSummary[];
}

export async function getAttemptsForTest(
  testId: string,
  userId: string,
): Promise<AttemptSummary[]> {
  return listAttemptsForUser(userId, { testId });
}
