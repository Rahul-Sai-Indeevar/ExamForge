import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ExamRunner } from "@/components/attempts/exam-runner";
import type { AnswerValue } from "@examforge/core";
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
  }));

  const remainingSeconds = Math.max(0, Math.ceil((attempt.endsAt.getTime() - Date.now()) / 1000));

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
      showTimer={snapshot.settings.showTimer}
      allowReview={snapshot.settings.allowReviewBeforeSubmit}
    />
  );
}
