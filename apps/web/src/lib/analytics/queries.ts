import "server-only";

import { and, asc, count, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { answers, attempts, getDb, tests } from "@examforge/db";
import {
  buildProfileAnalytics,
  gradeAttempt,
  type ProfileAnalytics,
  type ProfileAnalyticsAttempt,
} from "@examforge/core";
import type { AnalyticsFilters } from "./params";

export interface AnalyticsTestOption {
  id: string;
  title: string;
  attemptCount: number;
}

/** Tests with completed attempts, for the profile analytics filter. */
export async function listAnalyticsTestsForUser(userId: string): Promise<AnalyticsTestOption[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: attempts.testId,
      title: tests.title,
      attemptCount: count(),
    })
    .from(attempts)
    .innerJoin(tests, eq(tests.id, attempts.testId))
    .where(
      and(
        eq(attempts.userId, userId),
        inArray(attempts.status, ["graded", "submitted"]),
        isNotNull(attempts.snapshot),
      ),
    )
    .groupBy(attempts.testId, tests.title)
    .orderBy(desc(count()), asc(tests.title));

  return rows;
}

/**
 * Load completed attempts and re-grade them from their immutable snapshot.
 * The profile view works on at most the latest 200 attempts so one page load
 * stays inexpensive while still covering a long practice history.
 */
export async function getUserAnalytics(
  userId: string,
  filters: AnalyticsFilters,
): Promise<ProfileAnalytics> {
  const db = getDb();
  const conditions = [
    eq(attempts.userId, userId),
    inArray(attempts.status, ["graded", "submitted"]),
    isNotNull(attempts.snapshot),
  ];

  if (filters.testId) conditions.push(eq(attempts.testId, filters.testId));
  if (filters.days !== null) {
    const since = new Date(Date.now() - filters.days * 24 * 60 * 60 * 1000);
    conditions.push(gte(attempts.startedAt, since));
  }

  const attemptRows = await db
    .select({
      id: attempts.id,
      testId: attempts.testId,
      testTitle: tests.title,
      startedAt: attempts.startedAt,
      durationSeconds: attempts.durationSeconds,
      snapshot: attempts.snapshot,
    })
    .from(attempts)
    .innerJoin(tests, eq(tests.id, attempts.testId))
    .where(and(...conditions))
    .orderBy(desc(attempts.startedAt))
    .limit(200);

  if (attemptRows.length === 0) return buildProfileAnalytics([]);

  const answerRows = await db
    .select({
      attemptId: answers.attemptId,
      questionId: answers.questionId,
      response: answers.response,
      timeSpentSeconds: answers.timeSpentSeconds,
    })
    .from(answers)
    .where(
      inArray(
        answers.attemptId,
        attemptRows.map((row) => row.id),
      ),
    );

  const answersByAttempt = new Map<string, typeof answerRows>();
  for (const answer of answerRows) {
    const existing = answersByAttempt.get(answer.attemptId);
    if (existing) existing.push(answer);
    else answersByAttempt.set(answer.attemptId, [answer]);
  }

  const analyticsAttempts: ProfileAnalyticsAttempt[] = [];

  for (const attempt of attemptRows) {
    const snapshot = attempt.snapshot;
    if (!snapshot) continue;

    const attemptAnswers = answersByAttempt.get(attempt.id) ?? [];
    const graded = gradeAttempt({
      questions: snapshot.questions,
      answers: attemptAnswers.map((answer) => ({
        questionId: answer.questionId,
        response: answer.response,
        timeSpentSeconds: answer.timeSpentSeconds,
      })),
      partialCreditMultiSelect: snapshot.markingScheme.partialCreditMultiSelect,
      numericTolerance: snapshot.markingScheme.numericTolerance,
    });

    analyticsAttempts.push({
      id: attempt.id,
      testId: attempt.testId,
      testTitle: snapshot.title || attempt.testTitle,
      startedAt: attempt.startedAt,
      durationSeconds: attempt.durationSeconds ?? 0,
      graded,
      questions: snapshot.questions,
      sections: snapshot.sections,
    });
  }

  return buildProfileAnalytics(analyticsAttempts);
}
