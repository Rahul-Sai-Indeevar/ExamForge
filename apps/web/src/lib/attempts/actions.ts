"use server";

import {
  buildSectionWindows,
  DEFAULT_TEST_SETTINGS,
  getActiveSectionWindow,
  gradeAttempt,
  type AttemptSnapshot,
  type Difficulty,
  type Question,
  type Section,
  type SubmittedAnswer,
} from "@examforge/core";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  answers,
  attemptEvents,
  attempts,
  getDb,
  leaderboardEntries,
  profiles,
  tests,
} from "@examforge/db";
import { requireUser } from "@/lib/auth";
import { normaliseResponse } from "@/lib/attempts/normalise";
import { trackEvent } from "@/lib/observability";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  getAnswersForAttempt,
  getAttemptForUser,
  getLatestPublishedVersion,
  getVersionContent,
} from "@/lib/tests/queries";

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    const current = copy[index];
    const other = copy[swap];
    if (current === undefined || other === undefined) continue;
    copy[index] = other;
    copy[swap] = current;
  }
  return copy;
}

export async function startAttemptAction(testId: string): Promise<void> {
  const user = await requireUser();
  const db = getDb();

  const [test] = await db
    .select()
    .from(tests)
    .where(and(eq(tests.id, testId), isNull(tests.deletedAt)))
    .limit(1);

  if (!test) redirect("/dashboard/tests");

  const isOwner = test.ownerId === user.id;
  if (test.visibility === "private" && !isOwner) redirect("/dashboard/tests");

  if (test.status !== "published") {
    redirect(isOwner ? `/dashboard/tests/${testId}?error=draft` : `/t/${test.slug}?error=draft`);
  }

  const version = await getLatestPublishedVersion(testId);
  if (!version) {
    redirect(isOwner ? `/dashboard/tests/${testId}?error=draft` : `/t/${test.slug}?error=draft`);
  }

  const settings = { ...DEFAULT_TEST_SETTINGS, ...version.settings };

  const [used] = await db
    .select({ value: count() })
    .from(attempts)
    .where(
      and(
        eq(attempts.userId, user.id),
        eq(attempts.testId, testId),
        inArray(attempts.status, ["graded", "submitted", "expired"]),
      ),
    );

  const attemptsUsed = used?.value ?? 0;
  if (settings.attemptsAllowed !== null && attemptsUsed >= settings.attemptsAllowed) {
    redirect(`/t/${test.slug}?error=limit`);
  }

  const limit = await consumeRateLimit("attempt:start", user.id);
  if (!limit.allowed) {
    await trackEvent("rate_limited", {
      category: "action",
      userId: user.id,
      path: `/t/${test.slug}`,
      payload: { scope: "attempt:start" },
    });
    redirect(`/t/${test.slug}?error=rate_limit`);
  }

  const [existing] = await db
    .select({ id: attempts.id, endsAt: attempts.endsAt })
    .from(attempts)
    .where(
      and(
        eq(attempts.userId, user.id),
        eq(attempts.testId, testId),
        eq(attempts.status, "in_progress"),
      ),
    )
    .orderBy(desc(attempts.startedAt))
    .limit(1);

  if (existing) {
    if (existing.endsAt.getTime() > Date.now()) {
      redirect(`/attempts/${existing.id}`);
    }

    await db
      .update(attempts)
      .set({ status: "expired", updatedAt: new Date() })
      .where(eq(attempts.id, existing.id));
  }

  const content = await getVersionContent(version.id);
  if (content.questions.length === 0) {
    redirect(isOwner ? `/dashboard/tests/${testId}?error=empty` : `/t/${test.slug}?error=empty`);
  }

  const orderedQuestions = settings.shuffleOptions
    ? content.questions.map((question) => ({
        ...question,
        options: shuffle(question.options),
      }))
    : content.questions;

  let snapshotQuestions: Question[] = orderedQuestions.map((question) => ({
    id: question.id,
    type: question.type,
    prompt: question.prompt,
    options: question.options,
    correctAnswer: question.correctAnswer,
    explanation: question.explanation ?? undefined,
    topic: question.topic ?? undefined,
    difficulty: (question.difficulty as Difficulty) ?? "medium",
    sectionId: question.sectionId ?? undefined,
    marks: question.marks,
    negativeMarks: question.negativeMarks,
    tolerance: question.tolerance,
    imageUrl: question.imageUrl ?? undefined,
  }));

  if (settings.shuffleQuestions) {
    snapshotQuestions = shuffle(snapshotQuestions);
  }

  const snapshotSections: Section[] = content.sections.map((section) => ({
    id: section.id,
    title: section.title,
    instructions: section.instructions ?? undefined,
    orderIndex: section.orderIndex,
    durationMinutes: section.durationMinutes ?? undefined,
    marksPerQuestion: section.marksPerQuestion ?? undefined,
  }));

  const startedAt = new Date();
  const overallEndsAt = new Date(startedAt.getTime() + settings.durationMinutes * 60_000);
  const sectionWindows = buildSectionWindows({
    sections: snapshotSections,
    questions: snapshotQuestions,
    startedAt,
    overallEndsAt,
    enabled: snapshotSections.some((section) => (section.durationMinutes ?? 0) > 0),
  });
  const lastWindow = sectionWindows?.[sectionWindows.length - 1];
  const endsAt = lastWindow
    ? new Date(Math.min(overallEndsAt.getTime(), lastWindow.endsAt))
    : overallEndsAt;

  const snapshot: AttemptSnapshot = {
    testId: test.id,
    versionId: version.id,
    title: version.title || test.title,
    questions: snapshotQuestions,
    sections: snapshotSections,
    settings,
    markingScheme: version.markingScheme,
    capturedAt: startedAt.toISOString(),
  };

  const [attempt] = await db
    .insert(attempts)
    .values({
      testId: test.id,
      versionId: version.id,
      userId: user.id,
      status: "in_progress",
      startedAt,
      endsAt,
      maxScore: snapshotQuestions.reduce((sum, question) => sum + question.marks, 0),
      questionOrder: snapshotQuestions.map((question) => question.id),
      snapshot,
    })
    .returning({ id: attempts.id });

  if (!attempt) redirect(`/t/${test.slug}?error=start`);

  await trackEvent("attempt_started", {
    userId: user.id,
    path: `/t/${test.slug}`,
    payload: {
      testId: test.id,
      attemptId: attempt.id,
      questionCount: snapshotQuestions.length,
    },
  });

  redirect(`/attempts/${attempt.id}`);
}

const responseSchema = z.union([
  z.string().max(500),
  z.array(z.string().max(8)).max(8),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);

const saveAnswerSchema = z.object({
  attemptId: z.string().uuid(),
  questionId: z.string().uuid(),
  response: responseSchema,
  timeSpentSeconds: z.number().int().min(0).max(21_600).optional(),
});

export interface SaveAnswerResult {
  ok: boolean;
  error?: string;
  expired?: boolean;
  sectionClosed?: boolean;
  savedAt?: string;
}

export async function saveAnswerAction(input: unknown): Promise<SaveAnswerResult> {
  const parsed = saveAnswerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid answer payload." };

  const user = await requireUser();
  const attempt = await getAttemptForUser(parsed.data.attemptId, user.id);
  if (!attempt) return { ok: false, error: "Attempt not found." };
  if (attempt.status !== "in_progress") {
    return { ok: false, error: "This attempt is already submitted." };
  }

  const now = Date.now();
  if (attempt.endsAt.getTime() <= now) return { ok: false, expired: true };

  const snapshot = attempt.snapshot;
  if (!snapshot) return { ok: false, error: "Attempt snapshot is missing." };

  const question = snapshot.questions.find((item) => item.id === parsed.data.questionId);
  if (!question) return { ok: false, error: "Question not found in this attempt." };

  const sectionWindows = buildSectionWindows({
    sections: snapshot.sections,
    questions: snapshot.questions,
    startedAt: attempt.startedAt,
    overallEndsAt: attempt.endsAt,
    enabled: snapshot.sections.some((section) => (section.durationMinutes ?? 0) > 0),
  });

  if (sectionWindows) {
    const activeSection = getActiveSectionWindow(sectionWindows, now);
    if (!activeSection) return { ok: false, expired: true };
    if (question.sectionId !== activeSection.sectionId) {
      return {
        ok: false,
        sectionClosed: true,
        error: "That section is closed. Answers can only be changed in the active section.",
      };
    }
  }

  const response = normaliseResponse(question, parsed.data.response);
  if (response === undefined)
    return { ok: false, error: "That answer is not valid for this question." };

  const db = getDb();
  const savedAt = new Date();
  const timeSpent = parsed.data.timeSpentSeconds ?? 0;

  await db
    .insert(answers)
    .values({
      attemptId: parsed.data.attemptId,
      questionId: parsed.data.questionId,
      response,
      timeSpentSeconds: timeSpent,
      updatedAt: savedAt,
    })
    .onConflictDoUpdate({
      target: [answers.attemptId, answers.questionId],
      set: { response, timeSpentSeconds: timeSpent, updatedAt: savedAt },
    });

  await db.update(attempts).set({ updatedAt: savedAt }).where(eq(attempts.id, attempt.id));

  return { ok: true, savedAt: savedAt.toISOString() };
}

const integrityEventSchema = z.object({
  attemptId: z.string().uuid(),
  type: z.enum(["tab_hidden", "window_blur", "paste", "copy"]),
  payload: z.record(z.unknown()).optional(),
});

/**
 * Advisory integrity signals from the attempt runner. They are recorded for
 * the test owner and never change a score automatically.
 */
export async function logAttemptEventAction(input: unknown): Promise<void> {
  const parsed = integrityEventSchema.safeParse(input);
  if (!parsed.success) return;

  const user = await requireUser();
  const attempt = await getAttemptForUser(parsed.data.attemptId, user.id);
  if (!attempt || attempt.status !== "in_progress") return;
  if (attempt.endsAt.getTime() <= Date.now()) return;

  const db = getDb();
  const now = new Date();
  const flags = Array.from(new Set([...(attempt.integrityFlags ?? []), parsed.data.type]));

  await db.insert(attemptEvents).values({
    attemptId: attempt.id,
    type: parsed.data.type,
    payload: parsed.data.payload ?? {},
    createdAt: now,
  });

  await db
    .update(attempts)
    .set({ integrityFlags: flags, updatedAt: now })
    .where(eq(attempts.id, attempt.id));
}

export async function submitAttemptAction(attemptId: string): Promise<void> {
  const user = await requireUser();
  // Answer rows do not depend on the attempt lookup, so fetch both in parallel.
  const [attempt, answerRows] = await Promise.all([
    getAttemptForUser(attemptId, user.id),
    getAnswersForAttempt(attemptId),
  ]);

  if (!attempt) redirect("/dashboard/attempts");
  if (attempt.status !== "in_progress") redirect(`/attempts/${attemptId}/results`);

  const snapshot = attempt.snapshot;
  if (!snapshot) {
    const db = getDb();
    await db
      .update(attempts)
      .set({ status: "expired", submittedAt: new Date(), updatedAt: new Date() })
      .where(eq(attempts.id, attemptId));
    redirect(`/attempts/${attemptId}/results`);
  }

  const submitted: SubmittedAnswer[] = answerRows.map((row) => ({
    questionId: row.questionId,
    response: row.response,
    timeSpentSeconds: row.timeSpentSeconds,
  }));

  const graded = gradeAttempt({
    questions: snapshot.questions,
    answers: submitted,
    partialCreditMultiSelect: snapshot.markingScheme.partialCreditMultiSelect,
    numericTolerance: snapshot.markingScheme.numericTolerance,
  });

  const submittedAt = new Date();
  const allowedDurationSeconds = Math.max(
    0,
    Math.round((attempt.endsAt.getTime() - attempt.startedAt.getTime()) / 1000),
  );
  const durationSeconds = Math.min(
    Math.max(0, Math.round((submittedAt.getTime() - attempt.startedAt.getTime()) / 1000)),
    allowedDurationSeconds,
  );

  const db = getDb();
  const resultByQuestion = new Map(graded.results.map((result) => [result.questionId, result]));
  const gradedAnswerRows = answerRows.flatMap((row) => {
    const result = resultByQuestion.get(row.questionId);
    if (!result) return [];
    return [
      {
        id: row.id,
        is_correct: result.status === "correct",
        awarded_marks: result.awardedMarks,
      },
    ];
  });

  await db.transaction(async (tx) => {
    // One bulk update replaces one round-trip per answer. On an 80-question
    // attempt this turns dozens of sequential remote writes into a single query.
    if (gradedAnswerRows.length > 0) {
      await tx.execute(sql`
        update ${answers}
        set is_correct = v.is_correct,
            awarded_marks = v.awarded_marks,
            updated_at = ${submittedAt.toISOString()}::timestamptz
        from jsonb_to_recordset(${JSON.stringify(gradedAnswerRows)}::jsonb)
          as v(id uuid, is_correct boolean, awarded_marks double precision)
        where ${answers.id} = v.id
      `);
    }

    await tx
      .update(attempts)
      .set({
        status: "graded",
        submittedAt,
        score: graded.totalMarks,
        maxScore: graded.maxMarks,
        correctCount: graded.correctCount,
        wrongCount: graded.wrongCount,
        unansweredCount: graded.unansweredCount,
        durationSeconds,
        updatedAt: submittedAt,
      })
      .where(eq(attempts.id, attemptId));

    const betterAttempt = sql`(
      excluded.best_percentage > ${leaderboardEntries}.best_percentage
      or (
        excluded.best_percentage = ${leaderboardEntries}.best_percentage
        and excluded.duration_seconds < ${leaderboardEntries}.duration_seconds
      )
      or (
        excluded.best_percentage = ${leaderboardEntries}.best_percentage
        and excluded.duration_seconds = ${leaderboardEntries}.duration_seconds
        and excluded.achieved_at < ${leaderboardEntries}.achieved_at
      )
    )`;

    await tx.execute(sql`
      insert into ${leaderboardEntries} (
        test_id,
        version_id,
        user_id,
        attempt_id,
        best_score,
        best_percentage,
        duration_seconds,
        attempt_count,
        achieved_at,
        updated_at
      )
      values (
        ${attempt.testId},
        ${attempt.versionId},
        ${user.id},
        ${attemptId},
        ${graded.totalMarks},
        ${graded.percentage},
        ${durationSeconds},
        1,
        ${submittedAt.toISOString()}::timestamptz,
        ${submittedAt.toISOString()}::timestamptz
      )
      on conflict (test_id, version_id, user_id) do update set
        attempt_count = ${leaderboardEntries}.attempt_count + 1,
        attempt_id = case when ${betterAttempt} then excluded.attempt_id else ${leaderboardEntries}.attempt_id end,
        best_score = case when ${betterAttempt} then excluded.best_score else ${leaderboardEntries}.best_score end,
        best_percentage = case when ${betterAttempt} then excluded.best_percentage else ${leaderboardEntries}.best_percentage end,
        duration_seconds = case when ${betterAttempt} then excluded.duration_seconds else ${leaderboardEntries}.duration_seconds end,
        achieved_at = case when ${betterAttempt} then excluded.achieved_at else ${leaderboardEntries}.achieved_at end,
        updated_at = excluded.updated_at
    `);

    await tx
      .update(profiles)
      .set({
        testsTaken: sql`${profiles.testsTaken} + 1`,
        updatedAt: submittedAt,
      })
      .where(eq(profiles.id, user.id));
  });

  await trackEvent("attempt_submitted", {
    userId: user.id,
    path: `/attempts/${attemptId}`,
    payload: {
      attemptId,
      testId: attempt.testId,
      percentage: Math.round(graded.percentage * 10) / 10,
      questionCount: snapshot.questions.length,
    },
  });

  redirect(`/attempts/${attemptId}/results`);
}
