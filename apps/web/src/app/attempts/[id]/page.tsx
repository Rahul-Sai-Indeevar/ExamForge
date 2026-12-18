import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ExamRunner } from "@/components/attempts/exam-runner";
import { buildSectionWindows, type AnswerValue } from "@examforge/core";
import { signQuestionImagePaths } from "@/lib/assets";
import { requireUser } from "@/lib/auth";
import { getAnswersForAttempt, getAttemptForUser } from "@/lib/tests/queries";

export const metadata: Metadata = {
  title: "Attempt",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const attempt = await getAttemptForUser(id, user.id);

  if (!attempt) notFound();
  if (attempt.status !== "in_progress") redirect(`/attempts/${id}/results`);

  const snapshot = attempt.snapshot;
  if (!snapshot) redirect(`/attempts/${id}/results`);

  const answerRows = await getAnswersForAttempt(id);
  const questionImageUrls = await signQuestionImagePaths(
    snapshot.questions.map((question) => question.imageUrl),
  );
  const initialAnswers: Record<string, AnswerValue> = {};

  for (const row of answerRows) {
    if (row.response !== null) initialAnswers[row.questionId] = row.response;
  }

  const questions = snapshot.questions.map((question) => ({
    id: question.id,
    type: question.type,
    prompt: question.prompt,
    options: question.options,
    marks: question.marks,
    negativeMarks: question.negativeMarks,
    sectionId: question.sectionId,
    topic: question.topic,
    imageUrl: question.imageUrl ? questionImageUrls[question.imageUrl] : undefined,
  }));

  const now = Date.now();
  const sectionWindows = buildSectionWindows({
    sections: snapshot.sections,
    questions: snapshot.questions,
    startedAt: attempt.startedAt,
    overallEndsAt: attempt.endsAt,
    enabled: snapshot.sections.some((section) => (section.durationMinutes ?? 0) > 0),
  })?.map((window) => ({
    sectionId: window.sectionId,
    startOffsetSeconds: Math.max(
      0,
      Math.floor((window.startsAt - attempt.startedAt.getTime()) / 1000),
    ),
    endOffsetSeconds: Math.max(0, Math.floor((window.endsAt - attempt.startedAt.getTime()) / 1000)),
  }));
  const remainingSeconds = Math.max(0, Math.ceil((attempt.endsAt.getTime() - now) / 1000));
  const initialElapsedSeconds = Math.max(0, Math.floor((now - attempt.startedAt.getTime()) / 1000));

  return (
    <ExamRunner
      attemptId={id}
      title={snapshot.title}
      questions={questions}
      sections={snapshot.sections.map((section) => ({
        id: section.id,
        title: section.title,
        instructions: section.instructions,
      }))}
      initialAnswers={initialAnswers}
      initialRemainingSeconds={remainingSeconds}
      initialElapsedSeconds={initialElapsedSeconds}
      sectionWindows={sectionWindows}
      showTimer={snapshot.settings.showTimer}
      allowReview={snapshot.settings.allowReviewBeforeSubmit}
    />
  );
}
