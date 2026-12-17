import "server-only";

import { and, count, eq, inArray, sql } from "drizzle-orm";
import { getDb, testRatings } from "@examforge/db";
import type { RatingAggregate, TestRatingSummary } from "./types";

function normaliseAverage(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  return Math.round(Number(value) * 10) / 10;
}

export async function getRatingSummariesForTests(
  testIds: string[],
): Promise<Map<string, RatingAggregate>> {
  if (testIds.length === 0) return new Map();

  const db = getDb();
  const rows = await db
    .select({
      testId: testRatings.testId,
      average: sql<number | null>`avg(${testRatings.rating})::double precision`,
      value: count(),
    })
    .from(testRatings)
    .where(inArray(testRatings.testId, testIds))
    .groupBy(testRatings.testId);

  return new Map(
    rows.map((row) => [
      row.testId,
      { average: normaliseAverage(row.average), count: Number(row.value) },
    ]),
  );
}

export async function getTestRatingSummary(
  testId: string,
  userId: string | null,
): Promise<TestRatingSummary> {
  const db = getDb();
  const [[aggregate], mine] = await Promise.all([
    db
      .select({
        average: sql<number | null>`avg(${testRatings.rating})::double precision`,
        value: count(),
      })
      .from(testRatings)
      .where(eq(testRatings.testId, testId)),
    userId
      ? db
          .select({ rating: testRatings.rating })
          .from(testRatings)
          .where(and(eq(testRatings.testId, testId), eq(testRatings.userId, userId)))
          .limit(1)
      : Promise.resolve([]),
  ]);

  return {
    average: normaliseAverage(aggregate?.average),
    count: Number(aggregate?.value ?? 0),
    currentUserRating: mine[0]?.rating ?? null,
  };
}
