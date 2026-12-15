import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  History,
  Play,
  ShieldAlert,
  SlidersHorizontal,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { ScoreTrendChart } from "@/components/attempts/score-trend-chart";
import { Badge, Select, type BadgeTone } from "@/components/ui/form";
import { requireUser } from "@/lib/auth";
import { formatDateTime, formatDuration, formatShortDate } from "@/lib/format";
import {
  listAttemptsForUser,
  listAttemptTestsForUser,
  type AttemptHistorySort,
  type AttemptHistoryStatus,
} from "@/lib/tests/queries";

export const metadata: Metadata = {
  title: "Attempts",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const statusValues: AttemptHistoryStatus[] = ["graded", "in_progress", "expired", "submitted"];
const sortValues: AttemptHistorySort[] = ["recent", "oldest", "best", "worst"];
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const statusLabels: Record<AttemptHistoryStatus, string> = {
  graded: "Graded",
  in_progress: "In progress",
  expired: "Expired",
  submitted: "Submitted",
};

const sortLabels: Record<AttemptHistorySort, string> = {
  recent: "Newest first",
  oldest: "Oldest first",
  best: "Best score",
  worst: "Lowest score",
};

function attemptTone(status: string): BadgeTone {
  switch (status) {
    case "graded":
      return "emerald";
    case "in_progress":
      return "amber";
    case "submitted":
      return "sky";
    case "expired":
    case "abandoned":
      return "red";
    default:
      return "neutral";
  }
}

export default async function AttemptsPage({
  searchParams,
}: {
  searchParams: Promise<{ test?: string; status?: string; sort?: string }>;
}) {
  const query = await searchParams;
  const rawTest = typeof query.test === "string" ? query.test : "";
  const testId = uuidPattern.test(rawTest) ? rawTest : undefined;
  const rawStatus = typeof query.status === "string" ? query.status : "";
  const status = statusValues.includes(rawStatus as AttemptHistoryStatus)
    ? (rawStatus as AttemptHistoryStatus)
    : undefined;
  const rawSort = typeof query.sort === "string" ? query.sort : "";
  const sort: AttemptHistorySort = sortValues.includes(rawSort as AttemptHistorySort)
    ? (rawSort as AttemptHistorySort)
    : "recent";

  const user = await requireUser();
  const [attempts, testOptions] = await Promise.all([
    listAttemptsForUser(user.id, { testId, status, sort }),
    listAttemptTestsForUser(user.id),
  ]);

  const hasAnyAttempts = testOptions.length > 0;
  const hasFilters = Boolean(testId || status || sort !== "recent");
  const graded = attempts.filter(
    (attempt) => attempt.status === "graded" || attempt.status === "submitted",
  );
  const bestPercentage =
    graded.length > 0 ? Math.max(...graded.map((attempt) => attempt.percentage)) : null;
  const chronological = [...graded]
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
    .slice(-20);
  const latestPercentage = chronological.at(-1)?.percentage ?? null;
  const averagePercentage =
    chronological.length > 0
      ? Math.round(
          (chronological.reduce((sum, attempt) => sum + attempt.percentage, 0) /
            chronological.length) *
            10,
        ) / 10
      : null;
  const trendPoints = chronological.map((attempt, index) => ({
    id: attempt.id,
    label: formatShortDate(attempt.startedAt),
    value: attempt.percentage,
    detail: `${attempt.testTitle} · ${formatDateTime(attempt.startedAt)}`,
    highlighted: index === chronological.length - 1,
  }));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
            Attempts
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Every timed attempt, with filters, score trends and retake comparisons.
          </p>
        </div>
        {attempts.length > 0 ? (
          <div className="flex gap-3 text-sm">
            <span className="rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2">
              <span className="text-slate-500">Completed</span>{" "}
              <span className="font-semibold text-slate-100">{graded.length}</span>
            </span>
            {bestPercentage !== null ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2">
                <Trophy className="size-4 text-amber-300" />
                <span className="text-slate-500">Best</span>{" "}
                <span className="font-semibold text-slate-100">{Math.round(bestPercentage)}%</span>
              </span>
            ) : null}
          </div>
        ) : null}
      </header>

      {!hasAnyAttempts ? (
        <div className="card-surface rounded-xl px-6 py-12 text-center">
          <History className="mx-auto size-8 text-slate-600" aria-hidden />
          <h2 className="mt-3 text-base font-semibold text-slate-100">No attempts yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
            Publish a test, then start a timed attempt. Answers autosave, and you get the score
            immediately after submitting.
          </p>
          <Link
            href="/dashboard/tests"
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
          >
            <Play className="size-4" /> Go to my tests
          </Link>
        </div>
      ) : (
        <>
          <form
            method="get"
            action="/dashboard/attempts"
            className="card-surface grid gap-3 rounded-xl p-4 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end"
          >
            <label className="block space-y-1.5">
              <span className="block text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                Test
              </span>
              <Select name="test" defaultValue={testId ?? ""} aria-label="Filter by test">
                <option value="">All tests</option>
                {testOptions.map((test) => (
                  <option key={test.id} value={test.id}>
                    {test.title}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block space-y-1.5">
              <span className="block text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                Status
              </span>
              <Select name="status" defaultValue={status ?? ""} aria-label="Filter by status">
                <option value="">All statuses</option>
                {statusValues.map((value) => (
                  <option key={value} value={value}>
                    {statusLabels[value]}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block space-y-1.5">
              <span className="block text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                Sort
              </span>
              <Select name="sort" defaultValue={sort} aria-label="Sort attempts">
                {sortValues.map((value) => (
                  <option key={value} value={value}>
                    {sortLabels[value]}
                  </option>
                ))}
              </Select>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                data-testid="apply-attempt-filters"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
              >
                <SlidersHorizontal className="size-4" /> Apply
              </button>
              {hasFilters ? (
                <Link
                  href="/dashboard/attempts"
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-white/15 px-3 text-sm text-slate-300 transition hover:border-white/30 hover:bg-white/5"
                >
                  Reset
                </Link>
              ) : null}
            </div>
          </form>

          {attempts.length === 0 ? (
            <div className="card-surface rounded-xl px-6 py-10 text-center">
              <p className="text-sm font-semibold text-slate-100">
                No attempts match these filters
              </p>
              <p className="mt-1 text-sm text-slate-400">
                Try a different test or status, or reset the filters to see your full history.
              </p>
              <Link
                href="/dashboard/attempts"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-200 transition hover:border-white/30 hover:bg-white/5"
              >
                Reset filters <ArrowRight className="size-3.5" />
              </Link>
            </div>
          ) : (
            <>
              {graded.length > 0 ? (
                <section
                  className="card-surface rounded-xl p-4 sm:p-5"
                  data-testid="attempts-trend"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                        <TrendingUp className="size-4 text-emerald-300" aria-hidden />
                        Score trend
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Graded attempts in chronological order (up to the last 20).
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-slate-400">
                      {latestPercentage !== null ? (
                        <span>
                          Latest <strong className="text-slate-100">{latestPercentage}%</strong>
                        </span>
                      ) : null}
                      {bestPercentage !== null ? (
                        <span>
                          Best{" "}
                          <strong className="text-slate-100">
                            {Math.round(bestPercentage * 100) / 100}%
                          </strong>
                        </span>
                      ) : null}
                      {averagePercentage !== null ? (
                        <span>
                          Average <strong className="text-slate-100">{averagePercentage}%</strong>
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-3">
                    <ScoreTrendChart points={trendPoints} ariaLabel="Score trend by attempt" />
                  </div>
                </section>
              ) : null}

              <div className="space-y-2">
                {attempts.map((attempt) => {
                  const attempted = attempt.correctCount + attempt.wrongCount;
                  const accuracy =
                    attempted > 0
                      ? Math.round((attempt.correctCount / attempted) * 10000) / 100
                      : 0;
                  return (
                    <article
                      key={attempt.id}
                      className="card-surface flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/dashboard/tests/${attempt.testId}`}
                            className="truncate text-sm font-medium text-slate-100 hover:text-white"
                          >
                            {attempt.testTitle}
                          </Link>
                          <Badge tone={attemptTone(attempt.status)}>
                            {attempt.status.replace("_", " ")}
                          </Badge>
                          {attempt.integrityFlags.length > 0 ? (
                            <Badge tone="amber">
                              <ShieldAlert className="mr-1 size-3" />
                              {attempt.integrityFlags.length} signal
                              {attempt.integrityFlags.length === 1 ? "" : "s"}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Started {formatDateTime(attempt.startedAt)}
                          {attempt.submittedAt
                            ? ` · Submitted ${formatDateTime(attempt.submittedAt)}`
                            : ""}
                          {attempt.status === "graded" || attempt.status === "submitted"
                            ? ` · ${attempt.correctCount} correct, ${attempt.wrongCount} wrong, ${attempt.unansweredCount} skipped · ${accuracy}% accuracy`
                            : ""}
                          {attempt.durationSeconds !== null
                            ? ` · Time ${formatDuration(attempt.durationSeconds)}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="text-sm font-semibold text-slate-100">
                            {attempt.status === "in_progress"
                              ? "—"
                              : `${attempt.score} / ${attempt.maxScore}`}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {attempt.status === "in_progress"
                              ? "In progress"
                              : `${attempt.percentage}%`}
                          </p>
                        </div>

                        {attempt.status === "in_progress" ? (
                          <Link
                            href={`/attempts/${attempt.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-400/20"
                          >
                            Resume <ArrowRight className="size-3.5" />
                          </Link>
                        ) : attempt.status === "graded" || attempt.status === "submitted" ? (
                          <Link
                            href={`/attempts/${attempt.id}/results`}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 transition hover:border-white/30 hover:bg-white/5"
                          >
                            Results <ArrowRight className="size-3.5" />
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-500">No result</span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
