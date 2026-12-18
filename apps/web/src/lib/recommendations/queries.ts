import "server-only";

import { DEFAULT_TEST_SETTINGS, rankSimilarTests, type RecommendationSeed } from "@examforge/core";
import { and, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { attempts, getDb, questions, testVersions, tests } from "@examforge/db";
import { getRatingSummariesForTests } from "@/lib/ratings/queries";
import type { SimilarTestCard } from "./types";

const CANDIDATE_LIMIT = 300;

export interface RecommendationSeedTest {
  id: string;
  title: string;
  examType: string | null;
  subject: string | null;
  difficulty: string;
  language: string;
  tags: string[];
}

function publicTestConditions() {
  return [
    eq(tests.status, "published"),
    eq(tests.visibility, "public"),
    isNull(tests.deletedAt),
    isNotNull(tests.rightsAttestedAt),
  ];
}

export async function getSimilarTestsForTest({
  test,
  userId,
  limit = 3,
}: {
  test: RecommendationSeedTest;
  userId: string | null;
  limit?: number;
}): Promise<SimilarTestCard[]> {
  const db = getDb();
  const attemptedRows = userId
    ? await db
        .selectDistinct({ testId: attempts.testId })
        .from(attempts)
        .where(eq(attempts.userId, userId))
    : [];

  const excluded = new Set([test.id, ...attemptedRows.map((row) => row.testId)]);

  const candidateRows = await db
    .select({
      id: tests.id,
      slug: tests.slug,
      title: tests.title,
      description: tests.description,
      examType: tests.examType,
      subject: tests.subject,
      difficulty: tests.difficulty,
      language: tests.language,
      tags: tests.tags,
      settings: tests.settings,
      aiGenerated: tests.aiGenerated,
      publishedAt: tests.publishedAt,
    })
    .from(tests)
    .where(and(...publicTestConditions()))
    .orderBy(desc(tests.publishedAt))
    .limit(CANDIDATE_LIMIT);

  const candidates = candidateRows.filter((row) => !excluded.has(row.id));
  if (candidates.length === 0) return [];

  const candidateIds = candidates.map((row) => row.id);
  const aiGeneratedByTest = new Map(candidates.map((row) => [row.id, row.aiGenerated] as const));

  const [versionRows, attemptStats, ratings] = await Promise.all([
    db
      .select({
        id: testVersions.id,
        testId: testVersions.testId,
        version: testVersions.version,
        settings: testVersions.settings,
      })
      .from(testVersions)
      .where(and(inArray(testVersions.testId, candidateIds), isNotNull(testVersions.publishedAt))),
    db
      .select({
        testId: attempts.testId,
        attemptCount: count(),
        participantCount: sql<number>`count(distinct ${attempts.userId})::int`,
        popularity: sql<number>`coalesce(sum(exp(-greatest(extract(epoch from (now() - coalesce(${attempts.submittedAt}, ${attempts.updatedAt}, ${attempts.startedAt}))), 0) / 2592000.0)), 0)::double precision`,
      })
      .from(attempts)
      .where(
        and(
          inArray(attempts.testId, candidateIds),
          inArray(attempts.status, ["graded", "submitted"]),
        ),
      )
      .groupBy(attempts.testId),
    getRatingSummariesForTests(candidateIds),
  ]);

  const latestVersionByTest = new Map<string, (typeof versionRows)[number]>();
  for (const version of versionRows) {
    const current = latestVersionByTest.get(version.testId);
    if (!current || version.version > current.version)
      latestVersionByTest.set(version.testId, version);
  }

  const versionIds = Array.from(latestVersionByTest.values()).map((version) => version.id);
  const questionCounts =
    versionIds.length > 0
      ? await db
          .select({ versionId: questions.versionId, value: count() })
          .from(questions)
          .where(inArray(questions.versionId, versionIds))
          .groupBy(questions.versionId)
      : [];

  const questionCountByVersion = new Map(
    questionCounts.map((row) => [row.versionId, row.value] as const),
  );
  const attemptsByTest = new Map(attemptStats.map((row) => [row.testId, row] as const));

  const seed: RecommendationSeed = {
    id: test.id,
    title: test.title,
    examType: test.examType,
    subject: test.subject,
    difficulty: test.difficulty,
    language: test.language,
    tags: test.tags,
  };

  const recommendationCandidates = candidates.flatMap((row) => {
    const version = latestVersionByTest.get(row.id);
    if (!version) return [];
    const attemptStat = attemptsByTest.get(row.id);
    const rating = ratings.get(row.id);

    return [
      {
        id: row.id,
        slug: row.slug,
        title: row.title,
        description: row.description,
        examType: row.examType,
        subject: row.subject,
        difficulty: row.difficulty,
        language: row.language,
        tags: row.tags,
        questionCount: questionCountByVersion.get(version.id) ?? 0,
        durationMinutes: { ...DEFAULT_TEST_SETTINGS, ...version.settings }.durationMinutes,
        publishedAt: row.publishedAt,
        attemptCount: Number(attemptStat?.attemptCount ?? 0),
        participantCount: Number(attemptStat?.participantCount ?? 0),
        popularity: Number(attemptStat?.popularity ?? 0),
        ratingAverage: rating?.average ?? null,
        ratingCount: rating?.count ?? 0,
      },
    ];
  });

  return rankSimilarTests(seed, recommendationCandidates, {
    now: new Date(),
    limit,
    excludeTestIds: excluded,
  }).map((item) => ({
    id: item.id,
    slug: item.slug,
    title: item.title,
    description: item.description,
    examType: item.examType,
    subject: item.subject,
    difficulty: item.difficulty,
    language: item.language,
    tags: item.tags,
    questionCount: item.questionCount,
    durationMinutes: item.durationMinutes,
    attemptCount: item.attemptCount,
    participantCount: item.participantCount,
    ratingAverage: item.ratingAverage,
    ratingCount: item.ratingCount,
    score: item.score,
    reasons: item.reasons,
    aiGenerated: aiGeneratedByTest.get(item.id) ?? false,
  }));
}
