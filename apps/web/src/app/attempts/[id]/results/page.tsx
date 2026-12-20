import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Minus,
  MinusCircle,
  RotateCcw,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  XCircle,
} from "lucide-react";
import {
  buildAttemptMetrics,
  compareAttemptMetrics,
  findWeakTopics,
  gradeAttempt,
  WEAK_TOPIC_THRESHOLD,
  type AnswerValue,
  type AttemptComparison,
  type BreakdownRow,
  type Question,
  type QuestionResult,
  type SubmittedAnswer,
  type TopicDelta,
} from "@examforge/core";
import { AttemptAnalytics } from "@/components/analytics/attempt-analytics";
import { ScoreTrendChart } from "@/components/attempts/score-trend-chart";
import { SimilarTests } from "@/components/recommendations/similar-tests";
import { Badge, type BadgeTone } from "@/components/ui/form";
import { signQuestionImagePaths } from "@/lib/assets";
import { startAttemptAction } from "@/lib/attempts/actions";
import { requireUser } from "@/lib/auth";
import { formatDateTime, formatDuration, formatShortDate } from "@/lib/format";
import { getTestLeaderboard } from "@/lib/leaderboards/queries";
import { getSimilarTestsForTest } from "@/lib/recommendations/queries";
import {
  getAnswersForAttempt,
  getAttemptEvents,
  getAttemptForUser,
  getTestById,
  getVersionById,
  listGradedAttemptSummariesForTest,
  type AttemptSummary,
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

  if (!snapshot) {
    const test = await getTestById(attempt.testId);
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

  const [test, answerRows, attemptEventRows, gradedSummaries, attemptVersion, questionImageUrls] =
    await Promise.all([
      getTestById(attempt.testId),
      getAnswersForAttempt(id),
      getAttemptEvents(id),
      listGradedAttemptSummariesForTest(user.id, attempt.testId),
      getVersionById(attempt.versionId),
      signQuestionImagePaths(snapshot.questions.map((question) => question.imageUrl)),
    ]);
  const [testLeaderboard, similarTests] = await Promise.all([
    test && test.visibility !== "private" && test.rightsAttestedAt
      ? getTestLeaderboard(test.id, attempt.versionId, user.id, 1)
      : Promise.resolve(null),
    test ? getSimilarTestsForTest({ test, userId: user.id, limit: 3 }) : Promise.resolve([]),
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
  const currentMetrics = buildAttemptMetrics(graded, attempt.durationSeconds);

  const priorSummaries = gradedSummaries.filter((summary) => summary.id !== attempt.id);
  const previousSummary =
    priorSummaries
      .filter((summary) => summary.startedAt.getTime() < attempt.startedAt.getTime())
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0] ?? null;
  const bestSummary = priorSummaries.reduce<AttemptSummary | null>((best, candidate) => {
    if (!best) return candidate;
    if (candidate.percentage !== best.percentage) {
      return candidate.percentage > best.percentage ? candidate : best;
    }
    const candidateDuration = candidate.durationSeconds ?? Number.POSITIVE_INFINITY;
    const bestDuration = best.durationSeconds ?? Number.POSITIVE_INFINITY;
    if (candidateDuration !== bestDuration) {
      return candidateDuration < bestDuration ? candidate : best;
    }
    const candidateSubmitted = candidate.submittedAt?.getTime() ?? Number.POSITIVE_INFINITY;
    const bestSubmitted = best.submittedAt?.getTime() ?? Number.POSITIVE_INFINITY;
    return candidateSubmitted < bestSubmitted ? candidate : best;
  }, null);

  const baselineIds = Array.from(
    new Set(
      [previousSummary?.id, bestSummary?.id].filter((value): value is string => Boolean(value)),
    ),
  );
  const baselineMetricsById = new Map<string, ReturnType<typeof buildAttemptMetrics>>();
  await Promise.all(
    baselineIds.map(async (baselineId) => {
      const [baselineAttempt, baselineAnswers] = await Promise.all([
        getAttemptForUser(baselineId, user.id),
        getAnswersForAttempt(baselineId),
      ]);
      if (!baselineAttempt?.snapshot) return;
      const baselineGraded = gradeAttempt({
        questions: baselineAttempt.snapshot.questions,
        answers: baselineAnswers.map((row) => ({
          questionId: row.questionId,
          response: row.response,
          timeSpentSeconds: row.timeSpentSeconds,
        })),
        partialCreditMultiSelect: baselineAttempt.snapshot.markingScheme.partialCreditMultiSelect,
        numericTolerance: baselineAttempt.snapshot.markingScheme.numericTolerance,
      });
      baselineMetricsById.set(
        baselineId,
        buildAttemptMetrics(baselineGraded, baselineAttempt.durationSeconds),
      );
    }),
  );

  const previousMetrics = previousSummary
    ? (baselineMetricsById.get(previousSummary.id) ?? null)
    : null;
  const bestMetrics = bestSummary ? (baselineMetricsById.get(bestSummary.id) ?? null) : null;
  const previousComparison =
    previousMetrics !== null ? compareAttemptMetrics(currentMetrics, previousMetrics) : null;
  const bestComparison =
    bestMetrics !== null ? compareAttemptMetrics(currentMetrics, bestMetrics) : null;
  const weakTopics = findWeakTopics(graded.byTopic);
  const trendPoints = [...gradedSummaries]
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
    .slice(-20)
    .map((summary) => ({
      id: summary.id,
      label: formatShortDate(summary.startedAt),
      value: summary.id === attempt.id ? graded.percentage : summary.percentage,
      detail: formatDateTime(summary.startedAt),
      highlighted: summary.id === attempt.id,
    }));
  const bestTrendPercentage =
    trendPoints.length > 0 ? Math.max(...trendPoints.map((point) => point.value)) : null;

  const revealSetting = snapshot.settings.revealAnswers;
  const deadlinePassed = Date.now() > attempt.endsAt.getTime();
  const showAnswers =
    revealSetting === "immediately" || (revealSetting === "after_deadline" && deadlinePassed);

  const passed = graded.percentage >= snapshot.settings.passPercentage;
  const resultByQuestion = new Map(graded.results.map((result) => [result.questionId, result]));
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

      <main id="main-content" className="mx-auto max-w-5xl space-y-6 px-5 py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="emerald">Result</Badge>
              <Badge tone={attempt.status === "graded" ? "emerald" : "neutral"}>
                {attempt.status}
              </Badge>
              {attemptVersion ? (
                <Badge tone="neutral">Version {attemptVersion.version}</Badge>
              ) : null}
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
            {test && testLeaderboard ? (
              <Link
                href={
                  attemptVersion
                    ? `/t/${test.slug}/leaderboard?version=${attemptVersion.version}`
                    : `/t/${test.slug}/leaderboard`
                }
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 text-sm text-amber-200 transition hover:bg-amber-400/15"
              >
                <Trophy className="size-4" />
                {testLeaderboard.currentEntry
                  ? `Leaderboard #${testLeaderboard.currentEntry.rank}`
                  : "Leaderboard"}
              </Link>
            ) : null}
          </div>
        </div>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glow-frame card-surface rounded-xl p-4 sm:col-span-2">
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
                className={`h-full rounded-full transition-[width] duration-700 ${passed ? "shimmer-bar" : "bg-amber-400"}`}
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

        <section className="grid gap-3 lg:grid-cols-2" data-testid="attempt-comparison">
          <ComparisonCard
            kind="previous"
            title="Compared with your last attempt"
            comparison={previousComparison}
            baselineDate={previousComparison ? previousSummary?.startedAt : null}
            baselineHref={
              previousComparison && previousSummary
                ? `/attempts/${previousSummary.id}/results`
                : null
            }
            emptyMessage="This is your first graded attempt for this test, or the earlier attempt has no snapshot to compare. Retake it to unlock score, accuracy and topic deltas."
          />
          <ComparisonCard
            kind="best"
            title="Compared with your personal best"
            comparison={bestComparison}
            baselineDate={bestComparison ? bestSummary?.startedAt : null}
            baselineHref={
              bestComparison && bestSummary ? `/attempts/${bestSummary.id}/results` : null
            }
            emptyMessage="No earlier graded attempt to compare against yet. Your current attempt sets your baseline best."
          />
        </section>

        {graded.byTopic.length > 0 ? (
          <section
            className={`grid gap-3 ${previousComparison ? "lg:grid-cols-2" : ""}`}
            data-testid="topic-improvement"
          >
            <WeakTopicsCard weakTopics={weakTopics} threshold={WEAK_TOPIC_THRESHOLD} />
            {previousComparison ? <TopicDeltaCard topics={previousComparison.topics} /> : null}
          </section>
        ) : null}

        {trendPoints.length > 0 ? (
          <section className="card-surface rounded-xl p-4 sm:p-5" data-testid="results-trend">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <TrendingUp className="size-4 text-emerald-300" aria-hidden />
                  Score trend for this test
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  All graded attempts, oldest to newest (up to the last 20). This attempt is
                  highlighted.
                </p>
              </div>
              {bestTrendPercentage !== null ? (
                <span className="text-xs text-slate-400">
                  Best{" "}
                  <strong className="text-slate-100">
                    {Math.round(bestTrendPercentage * 100) / 100}%
                  </strong>
                </span>
              ) : null}
            </div>
            <div className="mt-3">
              <ScoreTrendChart
                points={trendPoints}
                ariaLabel={`Score trend for ${snapshot.title}`}
              />
            </div>
          </section>
        ) : null}

        <AttemptAnalytics
          graded={graded}
          questions={snapshot.questions}
          sections={snapshot.sections}
          durationSeconds={attempt.durationSeconds}
          testTitle={snapshot.title}
        />

        <SimilarTests tests={similarTests} seedTitle={snapshot.title} />

        {graded.byTopic.length + graded.byType.length > 0 ? (
          <section className="grid gap-3 lg:grid-cols-2">
            <Breakdown title="By topic" rows={graded.byTopic} />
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

                  {question.imageUrl && questionImageUrls[question.imageUrl] ? (
                    <div className="mt-3 rounded-lg border border-white/10 bg-black/20 p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={questionImageUrls[question.imageUrl]}
                        alt={`Figure for question ${index + 1}`}
                        className="max-h-80 w-auto rounded border border-white/10 bg-white object-contain"
                      />
                    </div>
                  ) : null}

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

type DeltaTone = "good" | "bad" | "neutral";

function percentageOf(row: Pick<BreakdownRow, "marks" | "maxMarks">): number {
  return row.maxMarks > 0 ? Math.round((row.marks / row.maxMarks) * 10000) / 100 : 0;
}

function formatSigned(value: number): string {
  const cleaned = value === 0 ? 0 : value;
  const absolute = Math.abs(cleaned);
  const text = Number.isInteger(absolute)
    ? String(absolute)
    : absolute.toFixed(2).replace(/\.?0+$/, "");
  if (cleaned > 0) return `+${text}`;
  if (cleaned < 0) return `-${text}`;
  return "0";
}

function higherBetterTone(delta: number): DeltaTone {
  return delta > 0 ? "good" : delta < 0 ? "bad" : "neutral";
}

function lowerBetterTone(delta: number): DeltaTone {
  return delta < 0 ? "good" : delta > 0 ? "bad" : "neutral";
}

function comparisonBadge(
  kind: "previous" | "best",
  comparison: AttemptComparison,
): { label: string; tone: BadgeTone; direction: "up" | "down" | "flat" } {
  const delta = comparison.score.delta;
  if (kind === "previous") {
    if (delta > 0) return { label: "Improved", tone: "emerald", direction: "up" };
    if (delta < 0) return { label: "Regressed", tone: "red", direction: "down" };
    return { label: "No change", tone: "neutral", direction: "flat" };
  }
  if (delta > 0) return { label: "New best", tone: "emerald", direction: "up" };
  if (delta < 0) return { label: "Below best", tone: "amber", direction: "down" };
  return { label: "Matched best", tone: "neutral", direction: "flat" };
}

function DeltaChip({
  label,
  value,
  hint,
  tone,
  testId,
}: {
  label: string;
  value: string;
  hint: string;
  tone: DeltaTone;
  testId: string;
}) {
  const toneClass =
    tone === "good"
      ? "border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-100"
      : tone === "bad"
        ? "border-red-400/25 bg-red-400/[0.07] text-red-100"
        : "border-white/10 bg-white/[0.03] text-slate-200";

  return (
    <div className={`rounded-lg border px-3 py-2 ${toneClass}`} data-testid={testId}>
      <p className="text-[10px] font-medium tracking-wide uppercase opacity-70">{label}</p>
      <p className="mt-0.5 text-base font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 truncate text-[10px] opacity-70" title={hint}>
        {hint}
      </p>
    </div>
  );
}

function ComparisonCard({
  kind,
  title,
  comparison,
  baselineDate,
  baselineHref,
  emptyMessage,
}: {
  kind: "previous" | "best";
  title: string;
  comparison: AttemptComparison | null;
  baselineDate: Date | null | undefined;
  baselineHref: string | null;
  emptyMessage: string;
}) {
  const badge = comparison ? comparisonBadge(kind, comparison) : null;
  const timeValue = comparison
    ? comparison.time.delta === 0
      ? "Same"
      : `${formatDuration(Math.abs(comparison.time.delta))} ${comparison.time.delta < 0 ? "faster" : "slower"}`
    : "";

  return (
    <div className="card-surface rounded-xl p-4 sm:p-5" data-testid={`comparison-${kind}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">{title}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {comparison && baselineDate
              ? `Baseline attempt: ${formatDateTime(baselineDate)}`
              : "Build a baseline by attempting this test again"}
          </p>
        </div>
        {badge ? (
          <Badge tone={badge.tone}>
            {badge.direction === "up" ? (
              <TrendingUp className="size-3" />
            ) : badge.direction === "down" ? (
              <TrendingDown className="size-3" />
            ) : (
              <Minus className="size-3" />
            )}
            {badge.label}
          </Badge>
        ) : null}
      </div>

      {comparison ? (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <DeltaChip
              label="Score"
              testId={`${kind}-delta-score`}
              value={`${formatSigned(comparison.score.delta)} marks`}
              hint={`${comparison.score.current} now · ${comparison.score.baseline} before`}
              tone={higherBetterTone(comparison.score.delta)}
            />
            <DeltaChip
              label="Percentage"
              testId={`${kind}-delta-percentage`}
              value={`${formatSigned(comparison.percentage.delta)} pts`}
              hint={`${comparison.percentage.current}% vs ${comparison.percentage.baseline}%`}
              tone={higherBetterTone(comparison.percentage.delta)}
            />
            <DeltaChip
              label="Accuracy"
              testId={`${kind}-delta-accuracy`}
              value={`${formatSigned(comparison.accuracy.delta)} pts`}
              hint={`${comparison.accuracy.current}% vs ${comparison.accuracy.baseline}%`}
              tone={higherBetterTone(comparison.accuracy.delta)}
            />
            <DeltaChip
              label="Time"
              testId={`${kind}-delta-time`}
              value={timeValue}
              hint={`${formatDuration(comparison.time.current)} vs ${formatDuration(comparison.time.baseline)}`}
              tone={lowerBetterTone(comparison.time.delta)}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Correct {comparison.correct.current} ({formatSigned(comparison.correct.delta)}), wrong{" "}
              {comparison.wrong.current} ({formatSigned(comparison.wrong.delta)}), skipped{" "}
              {comparison.skipped.current} ({formatSigned(comparison.skipped.delta)}).
            </span>
            {baselineHref ? (
              <Link
                href={baselineHref}
                className="inline-flex items-center gap-1 text-slate-400 transition hover:text-emerald-300"
              >
                Open baseline <ArrowRight className="size-3.5" />
              </Link>
            ) : null}
          </div>
        </>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-slate-400">{emptyMessage}</p>
      )}
    </div>
  );
}

function WeakTopicsCard({
  weakTopics,
  threshold,
}: {
  weakTopics: BreakdownRow[];
  threshold: number;
}) {
  const weakest = weakTopics[0];

  return (
    <div className="card-surface rounded-xl p-4 sm:p-5" data-testid="weak-topics">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
        <Target className="size-4 text-amber-300" aria-hidden />
        Weak topics
      </h2>
      <p className="mt-1 text-xs text-slate-500">
        Topics below {threshold}% of marks in this attempt.
      </p>

      {weakTopics.length === 0 ? (
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          No weak topics under {threshold}% in this attempt. Every topic is at or above the
          threshold.
        </p>
      ) : (
        <>
          <ul className="mt-3 space-y-2">
            {weakTopics.map((row) => (
              <li
                key={row.key}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/8 bg-black/20 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-200">{row.label}</p>
                  <p className="text-[11px] text-slate-500">
                    {row.correct} correct · {row.incorrect} wrong · {row.unanswered} skipped
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-amber-200">
                  {percentageOf(row)}%
                </span>
              </li>
            ))}
          </ul>
          {weakest ? (
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Focus next: <span className="font-medium text-amber-200">{weakest.label}</span> -{" "}
              {percentageOf(weakest)}% of marks; {weakest.correct}/{weakest.questionCount} correct.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function TopicDeltaCard({ topics }: { topics: TopicDelta[] }) {
  return (
    <div className="card-surface rounded-xl p-4 sm:p-5" data-testid="topic-deltas">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
        <TrendingUp className="size-4 text-sky-300" aria-hidden />
        Per-topic deltas
      </h2>
      <p className="mt-1 text-xs text-slate-500">
        Current marks percentage vs your last graded attempt, weakest first.
      </p>
      <ul className="mt-3 divide-y divide-white/6">
        {topics.map((topic) => {
          const deltaTone =
            topic.delta === null
              ? "text-sky-300"
              : topic.delta > 0
                ? "text-emerald-300"
                : topic.delta < 0
                  ? "text-red-300"
                  : "text-slate-400";
          const deltaLabel = topic.delta === null ? "New" : `${formatSigned(topic.delta)} pts`;
          return (
            <li
              key={topic.key}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              data-testid={`topic-delta-${topic.key}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-xs font-medium text-slate-200">{topic.label}</span>
                  {topic.isWeak ? <Badge tone="amber">Weak</Badge> : null}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {topic.currentCorrect} correct · {topic.currentIncorrect} wrong ·{" "}
                  {topic.currentUnanswered} skipped
                </p>
              </div>
              <div className="flex items-center gap-3 text-right text-xs">
                <div>
                  <p className="text-[10px] tracking-wide text-slate-500 uppercase">Now</p>
                  <p className="font-medium text-slate-200">{topic.currentPercentage}%</p>
                </div>
                <div>
                  <p className="text-[10px] tracking-wide text-slate-500 uppercase">Previous</p>
                  <p className="font-medium text-slate-300">
                    {topic.baselinePercentage === null ? "—" : `${topic.baselinePercentage}%`}
                  </p>
                </div>
                <div className="min-w-14">
                  <p className="text-[10px] tracking-wide text-slate-500 uppercase">Delta</p>
                  <p className={`font-semibold ${deltaTone}`}>{deltaLabel}</p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
