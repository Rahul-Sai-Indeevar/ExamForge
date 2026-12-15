import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  MinusCircle,
  RotateCcw,
  ShieldAlert,
  Trophy,
  XCircle,
} from "lucide-react";
import {
  gradeAttempt,
  type AnswerValue,
  type BreakdownRow,
  type Question,
  type QuestionResult,
  type SubmittedAnswer,
} from "@examforge/core";
import { Badge } from "@/components/ui/form";
import { startAttemptAction } from "@/lib/attempts/actions";
import { requireUser } from "@/lib/auth";
import { formatDateTime, formatDuration } from "@/lib/format";
import {
  getAnswersForAttempt,
  getAttemptEvents,
  getAttemptForUser,
  getTestById,
} from "@/lib/tests/queries";

export const metadata: Metadata = {
  title: "Results",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

function statusTone(status: QuestionResult["status"]) {
  if (status === "correct") return "border-emerald-400/45 bg-emerald-400/10";
  if (status === "incorrect") return "border-red-400/40 bg-red-400/10";
  return "border-white/10 bg-black/20";
}

function formatAnswer(question: Question | undefined, value: AnswerValue | null): string {
  if (value === null || value === undefined || value === "") return "Not answered";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "True" : "False";

  if (question?.options && typeof value === "string") {
    const option = question.options.find((item) => item.label === value);
    if (option) return `${option.label}. ${option.text}`;
  }

  return String(value);
}

function Breakdown({
  title,
  rows,
  labels,
}: {
  title: string;
  rows: BreakdownRow[];
  labels?: Map<string, string>;
}) {
  if (rows.length === 0) return null;

  return (
    <div className="card-surface rounded-xl p-4">
      <h3 className="text-xs font-semibold tracking-wide text-slate-400 uppercase">{title}</h3>
      <div className="mt-3 space-y-2">
        {rows.map((row) => {
          const percentage = row.maxMarks > 0 ? Math.round((row.marks / row.maxMarks) * 100) : 0;
          return (
            <div key={row.key}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-slate-300">{labels?.get(row.key) ?? row.label}</span>
                <span className="shrink-0 text-slate-400">
                  {row.marks}/{row.maxMarks} · {percentage}%
                </span>
              </div>
              <div className="mt-1 flex gap-1">
                {row.correct > 0 ? (
                  <span
                    className="h-1.5 rounded-full bg-emerald-400"
                    style={{ flex: row.correct }}
                  />
                ) : null}
                {row.incorrect > 0 ? (
                  <span className="h-1.5 rounded-full bg-red-400" style={{ flex: row.incorrect }} />
                ) : null}
                {row.unanswered > 0 ? (
                  <span
                    className="h-1.5 rounded-full bg-slate-600"
                    style={{ flex: row.unanswered }}
                  />
                ) : null}
                {row.correct + row.incorrect + row.unanswered === 0 ? (
                  <span className="h-1.5 flex-1 rounded-full bg-white/10" />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default async function ResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const attempt = await getAttemptForUser(id, user.id);

  if (!attempt) notFound();
  if (attempt.status === "in_progress") redirect(`/attempts/${id}`);

  const snapshot = attempt.snapshot;
  const test = await getTestById(attempt.testId);

  if (!snapshot) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-12">
        <div className="card-surface rounded-xl p-6 text-center">
          <MinusCircle className="mx-auto size-8 text-slate-500" />
          <h1 className="mt-3 text-xl font-semibold text-slate-100">This attempt expired</h1>
          <p className="mt-2 text-sm text-slate-400">
            The attempt ended before any answers were submitted, so there is no score to show.
          </p>
          {test ? (
            <form action={startAttemptAction.bind(null, test.id)} className="mt-5">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
              >
                <RotateCcw className="size-4" /> Try again
              </button>
            </form>
          ) : null}
          <Link
            href="/dashboard/attempts"
            className="mt-4 inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"
          >
            Back to attempts <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    );
  }

  const [answerRows, attemptEventRows] = await Promise.all([
    getAnswersForAttempt(id),
    getAttemptEvents(id),
  ]);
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

  const revealSetting = snapshot.settings.revealAnswers;
  const deadlinePassed = Date.now() > attempt.endsAt.getTime();
  const showAnswers =
    revealSetting === "immediately" || (revealSetting === "after_deadline" && deadlinePassed);

  const passed = graded.percentage >= snapshot.settings.passPercentage;
  const resultByQuestion = new Map(graded.results.map((result) => [result.questionId, result]));
  const sectionLabels = new Map(snapshot.sections.map((section) => [section.id, section.title]));
  const typeLabels = new Map([
    ["single_choice", "Single choice"],
    ["multi_choice", "Multiple choice"],
    ["true_false", "True / false"],
    ["numeric", "Numeric"],
    ["short_answer", "Short answer"],
  ]);
  const isTestOwner = Boolean(test && test.ownerId === user.id);
  const integrityCounts = new Map<string, number>();
  for (const event of attemptEventRows) {
    integrityCounts.set(event.type, (integrityCounts.get(event.type) ?? 0) + 1);
  }
  const integrityLabels: Record<string, string> = {
    tab_hidden: "Tab hidden",
    window_blur: "Window focus lost",
    paste: "Paste",
    copy: "Copy",
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-white/6">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Link href="/dashboard" className="text-sm text-slate-300 transition hover:text-white">
            <span className="inline-flex items-center gap-1.5">
              <ArrowLeft className="size-4" /> Dashboard
            </span>
          </Link>
          <Link
            href="/dashboard/attempts"
            className="text-sm text-slate-400 transition hover:text-white"
          >
            All attempts
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="emerald">Result</Badge>
              <Badge tone={attempt.status === "graded" ? "emerald" : "neutral"}>
                {attempt.status}
              </Badge>
              {passed ? (
                <Badge tone="emerald">Passed</Badge>
              ) : (
                <Badge tone="amber">Below pass mark</Badge>
              )}
            </div>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
              {snapshot.title}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Submitted {formatDateTime(attempt.submittedAt ?? attempt.updatedAt)}
              {attempt.durationSeconds !== null
                ? ` · Time used ${formatDuration(attempt.durationSeconds)}`
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {test ? (
              <form action={startAttemptAction.bind(null, test.id)}>
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 px-4 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5"
                >
                  <RotateCcw className="size-4" /> Retake
                </button>
              </form>
            ) : null}
            {test ? (
              <Link
                href={`/t/${test.slug}`}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5"
              >
                Test page
              </Link>
            ) : null}
          </div>
        </div>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card-surface rounded-xl p-4 sm:col-span-2">
            <p className="text-xs tracking-wide text-slate-500 uppercase">Score</p>
            <div className="mt-1 flex items-end gap-3">
              <p className="text-4xl font-semibold text-slate-50">{graded.totalMarks}</p>
              <p className="pb-1 text-sm text-slate-400">/ {graded.maxMarks} marks</p>
              <span
                className={`ml-auto rounded-full px-3 py-1 text-sm font-semibold ${
                  passed ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/15 text-amber-200"
                }`}
              >
                {graded.percentage}%
              </span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/5">
              <div
                className={`h-full rounded-full ${passed ? "bg-emerald-400" : "bg-amber-400"}`}
                style={{ width: `${Math.min(100, Math.max(0, graded.percentage))}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Pass mark {snapshot.settings.passPercentage}% · Accuracy {graded.accuracy}%
            </p>
          </div>

          <Stat
            icon={<CheckCircle2 className="size-4 text-emerald-400" />}
            label="Correct"
            value={`${graded.correctCount}`}
            hint={`${graded.attemptedCount} attempted`}
          />
          <Stat
            icon={<XCircle className="size-4 text-red-400" />}
            label="Wrong"
            value={`${graded.wrongCount}`}
            hint={`${graded.unansweredCount} skipped`}
          />
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <Info
            icon={<Clock className="size-4 text-sky-300" />}
            label="Time used"
            value={formatDuration(attempt.durationSeconds)}
          />
          <Info
            icon={<Trophy className="size-4 text-amber-300" />}
            label="Unanswered"
            value={`${graded.unansweredCount} question(s)`}
          />
        </section>

        {graded.bySection.length +
          graded.byTopic.length +
          graded.byDifficulty.length +
          graded.byType.length >
        0 ? (
          <section className="grid gap-3 lg:grid-cols-2">
            <Breakdown title="By section" rows={graded.bySection} labels={sectionLabels} />
            <Breakdown title="By topic" rows={graded.byTopic} />
            <Breakdown title="By difficulty" rows={graded.byDifficulty} />
            <Breakdown title="By question type" rows={graded.byType} labels={typeLabels} />
          </section>
        ) : null}

        {isTestOwner && attemptEventRows.length > 0 ? (
          <section className="rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-amber-300" />
              <h2 className="text-sm font-semibold text-slate-100">Integrity signals</h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Advisory only. These signals are recorded for the test owner and do not change the
              score automatically.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {Array.from(integrityCounts.entries()).map(([type, count]) => (
                <span
                  key={type}
                  className="rounded-md border border-white/10 bg-black/20 px-2 py-1 text-[11px] text-slate-300"
                >
                  {integrityLabels[type] ?? type}:{" "}
                  <strong className="text-slate-100">{count}</strong>
                </span>
              ))}
            </div>
          </section>
        ) : null}

        {!showAnswers ? (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-300">
            Correct answers are hidden for this test
            {revealSetting === "after_deadline" ? " until the attempt deadline passes." : "."}
          </div>
        ) : (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">Answer review</h2>
              <p className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-emerald-400" /> Correct
                </span>
                <span className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-red-400" /> Your wrong answer
                </span>
              </p>
            </div>

            {snapshot.questions.map((question, index) => {
              const result = resultByQuestion.get(question.id);
              const response = result?.response ?? null;
              const isMulti = question.type === "multi_choice";
              const selectedLabels = new Set(
                Array.isArray(response) ? response : typeof response === "string" ? [response] : [],
              );
              const correctLabels = new Set(
                Array.isArray(question.correctAnswer)
                  ? question.correctAnswer
                  : typeof question.correctAnswer === "string"
                    ? [question.correctAnswer]
                    : [],
              );
              const questionResult = result;

              return (
                <article
                  key={question.id}
                  className={`rounded-xl border p-4 ${questionResult ? statusTone(questionResult.status) : "border-white/10 bg-black/20"}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="rounded bg-white/5 px-1.5 py-0.5 font-semibold">
                        Q{index + 1}
                      </span>
                      {question.topic ? <span>{question.topic}</span> : null}
                      <span
                        className={
                          questionResult?.status === "correct"
                            ? "text-emerald-300"
                            : questionResult?.status === "incorrect"
                              ? "text-red-300"
                              : "text-slate-500"
                        }
                      >
                        {questionResult?.status === "correct"
                          ? "Correct"
                          : questionResult?.status === "incorrect"
                            ? "Wrong"
                            : "Not answered"}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">
                      {questionResult?.awardedMarks ?? 0} / {question.marks} marks
                    </span>
                  </div>

                  <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-slate-100">
                    {question.prompt}
                  </p>

                  {question.options && question.options.length > 0 ? (
                    <ul className="mt-3 space-y-1.5">
                      {question.options.map((option) => {
                        const selected = selectedLabels.has(option.label);
                        const correct = correctLabels.has(option.label);

                        return (
                          <li
                            key={option.label}
                            className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-sm ${
                              correct
                                ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-100"
                                : selected
                                  ? "border-red-400/40 bg-red-400/10 text-red-100"
                                  : "border-white/8 bg-black/20 text-slate-300"
                            }`}
                          >
                            <span className="mt-0.5 w-4 shrink-0 text-xs font-semibold">
                              {option.label}
                            </span>
                            <span className="flex-1 whitespace-pre-wrap">{option.text}</span>
                            {correct ? (
                              <CheckCircle2 className="size-4 shrink-0 text-emerald-300" />
                            ) : null}
                            {selected && !correct ? (
                              <XCircle className="size-4 shrink-0 text-red-300" />
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <p className="rounded-lg border border-white/8 bg-black/20 px-2.5 py-2 text-sm text-slate-300">
                        <span className="block text-[10px] tracking-wide text-slate-500 uppercase">
                          Your answer
                        </span>
                        {formatAnswer(question, response)}
                      </p>
                      <p className="rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-2 text-sm text-emerald-100">
                        <span className="block text-[10px] tracking-wide text-emerald-300/70 uppercase">
                          Correct answer
                        </span>
                        {formatAnswer(question, question.correctAnswer)}
                      </p>
                    </div>
                  )}

                  {isMulti ? (
                    <p className="mt-2 text-[11px] text-slate-500">
                      Selecting all correct labels is required for full marks.
                    </p>
                  ) : null}

                  {question.explanation ? (
                    <p className="mt-3 rounded-lg border border-white/8 bg-black/20 px-3 py-2 text-xs text-slate-300">
                      <span className="font-semibold text-slate-200">Explanation: </span>
                      {question.explanation}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-4">
          <Link
            href="/dashboard/attempts"
            className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"
          >
            <ArrowLeft className="size-4" /> All attempts
          </Link>
          {test ? (
            <Link
              href={`/t/${test.slug}`}
              className="inline-flex items-center gap-1 text-sm text-emerald-300 hover:text-emerald-200"
            >
              Back to test <ArrowRight className="size-4" />
            </Link>
          ) : null}
        </div>
      </main>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="card-surface rounded-xl p-4">
      <p className="flex items-center gap-1.5 text-xs tracking-wide text-slate-500 uppercase">
        {icon} {label}
      </p>
      <p className="mt-1 text-2xl font-semibold text-slate-100">{value}</p>
      {hint ? <p className="text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="card-surface flex items-center gap-3 rounded-xl px-4 py-3">
      {icon}
      <div>
        <p className="text-[11px] tracking-wide text-slate-500 uppercase">{label}</p>
        <p className="text-sm font-medium text-slate-100">{value}</p>
      </div>
    </div>
  );
}
