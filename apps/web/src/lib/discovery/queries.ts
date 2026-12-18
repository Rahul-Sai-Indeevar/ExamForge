import "server-only";

import { DEFAULT_TEST_SETTINGS, type TestSettings } from "@examforge/core";
import { and, count, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { attempts, getDb, profiles, questions, testVersions, tests } from "@examforge/db";
import { getRatingSummariesForTests } from "@/lib/ratings/queries";
import {
  durationMatchesBucket,
  questionCountMatchesBucket,
  type DiscoverFilters,
  type DurationBucket,
} from "./params";

const PAGE_SIZE = 12;

export interface PublicTestCard {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  examType: string | null;
  subject: string | null;
  difficulty: string;
  language: string;
  tags: string[];
  settings: TestSettings;
  aiGenerated: boolean;
  publishedAt: Date | null;
  ownerName: string;
  ownerUsername: string;
  questionCount: number;
  attemptCount: number;
  participantCount: number;
  relevance: number;
  ratingAverage: number | null;
  ratingCount: number;
}

export interface PublicTestSearchResult {
  tests: PublicTestCard[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export interface PublicFilterOptions {
  examTypes: string[];
  subjects: string[];
  languages: string[];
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

function searchDocument() {
  return sql`to_tsvector(
    'simple',
    coalesce(${tests.title}, '') || ' ' ||
    coalesce(${tests.description}, '') || ' ' ||
    coalesce(${tests.examType}, '') || ' ' ||
    coalesce(${tests.subject}, '') || ' ' ||
    coalesce(${tests.tags}::text, '')
  )`;
}

export async function searchPublicTests(filters: DiscoverFilters): Promise<PublicTestSearchResult> {
  const db = getDb();
  const conditions = publicTestConditions();

  if (filters.examType) conditions.push(eq(tests.examType, filters.examType));
  if (filters.subject) conditions.push(eq(tests.subject, filters.subject));
  if (filters.difficulty) conditions.push(eq(tests.difficulty, filters.difficulty));
  if (filters.language) conditions.push(eq(tests.language, filters.language));
  if (filters.tag) conditions.push(sql`jsonb_exists(${tests.tags}, ${filters.tag})`);

  if (filters.q) {
    const document = searchDocument();
    const tsQuery = sql`websearch_to_tsquery('simple', ${filters.q})`;
    const like = `%${filters.q}%`;
    conditions.push(sql`(
      ${document} @@ ${tsQuery}
      or ${tests.title} ilike ${like}
      or coalesce(${tests.description}, '') ilike ${like}
      or coalesce(${tests.examType}, '') ilike ${like}
      or coalesce(${tests.subject}, '') ilike ${like}
      or similarity(coalesce(${tests.title}, ''), ${filters.q}) > 0.12
      or word_similarity(${filters.q}, coalesce(${tests.title}, '')) > 0.45
    )`);
  }

  const relevance = filters.q
    ? sql<number>`(
        ts_rank_cd(${searchDocument()}, websearch_to_tsquery('simple', ${filters.q}))
        + similarity(coalesce(${tests.title}, ''), ${filters.q})
      )`
    : sql<number>`0`;

  const rows = await db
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
      ownerName: profiles.displayName,
      ownerUsername: profiles.username,
      relevance,
    })
    .from(tests)
    .innerJoin(profiles, eq(profiles.id, tests.ownerId))
    .where(and(...conditions));

  if (rows.length === 0) {
    return { tests: [], total: 0, page: 1, pageSize: PAGE_SIZE, pageCount: 0 };
  }

  const testIds = rows.map((row) => row.id);
  const versionRows = await db
    .select({
      id: testVersions.id,
      testId: testVersions.testId,
      version: testVersions.version,
      settings: testVersions.settings,
    })
    .from(testVersions)
    .where(and(inArray(testVersions.testId, testIds), isNotNull(testVersions.publishedAt)));

  const latestVersionByTest = new Map<string, (typeof versionRows)[number]>();
  for (const version of versionRows) {
    const current = latestVersionByTest.get(version.testId);
    if (!current || version.version > current.version)
      latestVersionByTest.set(version.testId, version);
  }

  const versionIds = Array.from(latestVersionByTest.values()).map((version) => version.id);

  const [questionCounts, attemptStats, ratings] = await Promise.all([
    versionIds.length > 0
      ? db
          .select({ versionId: questions.versionId, value: count() })
          .from(questions)
          .where(inArray(questions.versionId, versionIds))
          .groupBy(questions.versionId)
      : Promise.resolve([]),
    db
      .select({
        testId: attempts.testId,
        value: count(),
        participants: sql<number>`count(distinct ${attempts.userId})::int`,
      })
      .from(attempts)
      .where(
        and(inArray(attempts.testId, testIds), inArray(attempts.status, ["graded", "submitted"])),
      )
      .groupBy(attempts.testId),
    getRatingSummariesForTests(testIds),
  ]);

  const questionCountByVersion = new Map(
    questionCounts.map((row) => [row.versionId, row.value] as const),
  );
  const attemptsByTest = new Map(attemptStats.map((row) => [row.testId, row] as const));

  const enriched = rows
    .map((row) => {
      const version = latestVersionByTest.get(row.id);
      const settings = { ...DEFAULT_TEST_SETTINGS, ...(version?.settings ?? row.settings) };
      const attemptStat = attemptsByTest.get(row.id);
      const rating = ratings.get(row.id);

      return {
        ...row,
        settings,
        relevance: Number(row.relevance) || 0,
        questionCount: version ? (questionCountByVersion.get(version.id) ?? 0) : 0,
        attemptCount: attemptStat?.value ?? 0,
        participantCount: Number(attemptStat?.participants ?? 0),
        ratingAverage: rating?.average ?? null,
        ratingCount: rating?.count ?? 0,
      } satisfies PublicTestCard;
    })
    .filter(
      (test) =>
        durationMatchesBucket(test.settings.durationMinutes, filters.duration) &&
        questionCountMatchesBucket(test.questionCount, filters.questions),
    );

  enriched.sort((a, b) => {
    switch (filters.sort) {
      case "popular":
        return (
          b.attemptCount - a.attemptCount ||
          b.participantCount - a.participantCount ||
          (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0) ||
          a.title.localeCompare(b.title)
        );
      case "title":
        return a.title.localeCompare(b.title);
      case "relevance":
        return (
          b.relevance - a.relevance ||
          (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0) ||
          a.title.localeCompare(b.title)
        );
      default:
        return (
          (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0) ||
          a.title.localeCompare(b.title)
        );
    }
  });

  const pageCount = Math.ceil(enriched.length / PAGE_SIZE);
  const page = pageCount === 0 ? 1 : Math.min(filters.page, pageCount);
  const start = (page - 1) * PAGE_SIZE;

  return {
    tests: enriched.slice(start, start + PAGE_SIZE),
    total: enriched.length,
    page,
    pageSize: PAGE_SIZE,
    pageCount,
  };
}

export async function getPublicFilterOptions(): Promise<PublicFilterOptions> {
  const db = getDb();
  const rows = await db
    .select({
      examType: tests.examType,
      subject: tests.subject,
      language: tests.language,
      tags: tests.tags,
    })
    .from(tests)
    .where(and(...publicTestConditions()));

  const examTypes = new Set<string>();
  const subjects = new Set<string>();
  const languages = new Set<string>();
  const tagCounts = new Map<string, number>();

  for (const row of rows) {
    if (row.examType) examTypes.add(row.examType);
    if (row.subject) subjects.add(row.subject);
    if (row.language) languages.add(row.language);
    for (const tag of row.tags) {
      if (tag) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  const tags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 40)
    .map(([tag]) => tag);

  return {
    examTypes: Array.from(examTypes).sort((a, b) => a.localeCompare(b)),
    subjects: Array.from(subjects).sort((a, b) => a.localeCompare(b)),
    languages: Array.from(languages).sort((a, b) => a.localeCompare(b)),
    tags,
  };
}

export interface SharedTestMetadata {
  id: string;
  ownerId: string;
  slug: string;
  title: string;
  description: string | null;
  examType: string | null;
  subject: string | null;
  difficulty: string;
  visibility: string;
  status: string;
  tags: string[];
  publishedAt: Date | null;
  rightsAttestedAt: Date | null;
  ownerName: string;
  ownerUsername: string;
}

export async function getSharedTestMetadata(slug: string): Promise<SharedTestMetadata | null> {
  const db = getDb();
  const [row] = await db
    .select({
      id: tests.id,
      ownerId: tests.ownerId,
      slug: tests.slug,
      title: tests.title,
      description: tests.description,
      examType: tests.examType,
      subject: tests.subject,
      difficulty: tests.difficulty,
      visibility: tests.visibility,
      status: tests.status,
      tags: tests.tags,
      publishedAt: tests.publishedAt,
      rightsAttestedAt: tests.rightsAttestedAt,
      ownerName: profiles.displayName,
      ownerUsername: profiles.username,
    })
    .from(tests)
    .innerJoin(profiles, eq(profiles.id, tests.ownerId))
    .where(and(eq(tests.slug, slug), isNull(tests.deletedAt)))
    .limit(1);

  return row ?? null;
}

export function durationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours} hr` : `${hours} hr ${remainder} min`;
}

export function matchesDurationOption(minutes: number, bucket: DurationBucket | ""): boolean {
  return durationMatchesBucket(minutes, bucket);
}
