"use server";

import {
  DEFAULT_TEST_SETTINGS,
  gradeAttempt,
  type AttemptSnapshot,
  type Difficulty,
  type Question,
  type Section,
  type SubmittedAnswer,
} from "@examforge/core";
import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { answers, attempts, getDb, tests } from "@examforge/db";
import { requireUser } from "@/lib/auth";
import { normaliseResponse } from "@/lib/attempts/normalise";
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
  const endsAt = new Date(startedAt.getTime() + settings.durationMinutes * 60_000);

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
  if (attempt.endsAt.getTime() <= Date.now()) return { ok: false, expired: true };

  const snapshot = attempt.snapshot;
  if (!snapshot) return { ok: false, error: "Attempt snapshot is missing." };

  const question = snapshot.questions.find((item) => item.id === parsed.data.questionId);
  if (!question) return { ok: false, error: "Question not found in this attempt." };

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

export async function submitAttemptAction(attemptId: string): Promise<void> {
  const user = await requireUser();
  const attempt = await getAttemptForUser(attemptId, user.id);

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

  const answerRows = await getAnswersForAttempt(attemptId);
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
  const durationSeconds = Math.min(
    Math.max(0, Math.round((submittedAt.getTime() - attempt.startedAt.getTime()) / 1000)),
    snapshot.settings.durationMinutes * 60,
  );

  const db = getDb();
  const resultByQuestion = new Map(graded.results.map((result) => [result.questionId, result]));

  await db.transaction(async (tx) => {
    for (const row of answerRows) {
      const result = resultByQuestion.get(row.questionId);
      if (!result) continue;
      await tx
        .update(answers)
        .set({
          isCorrect: result.status === "correct",
          awardedMarks: result.awardedMarks,
          updatedAt: submittedAt,
        })
        .where(eq(answers.id, row.id));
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
  });

  redirect(`/attempts/${attemptId}/results`);
}
