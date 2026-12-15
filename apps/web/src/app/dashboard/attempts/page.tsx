import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, History, Play, ShieldAlert, Trophy } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/form";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { listAttemptsForUser } from "@/lib/tests/queries";

export const metadata: Metadata = {
  title: "Attempts",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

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

export default async function AttemptsPage() {
  const user = await requireUser();
  const attempts = await listAttemptsForUser(user.id);
  const graded = attempts.filter((attempt) => attempt.status === "graded");
  const best = graded.reduce((max, attempt) => Math.max(max, attempt.percentage), 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
            Attempts
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Every timed attempt, with scores and breakdowns.
          </p>
        </div>
        {attempts.length > 0 ? (
          <div className="flex gap-3 text-sm">
            <span className="rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2">
              <span className="text-slate-500">Completed</span>{" "}
              <span className="font-semibold text-slate-100">{graded.length}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2">
              <Trophy className="size-4 text-amber-300" />
              <span className="text-slate-500">Best</span>{" "}
              <span className="font-semibold text-slate-100">{Math.round(best)}%</span>
            </span>
          </div>
        ) : null}
      </header>

      {attempts.length === 0 ? (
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
        <div className="space-y-2">
          {attempts.map((attempt) => (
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
                  {attempt.submittedAt ? ` · Submitted ${formatDateTime(attempt.submittedAt)}` : ""}
                  {attempt.status === "graded"
                    ? ` · ${attempt.correctCount} correct, ${attempt.wrongCount} wrong, ${attempt.unansweredCount} skipped`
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
                    {attempt.status === "in_progress" ? "In progress" : `${attempt.percentage}%`}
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
          ))}
        </div>
      )}
    </div>
  );
}
