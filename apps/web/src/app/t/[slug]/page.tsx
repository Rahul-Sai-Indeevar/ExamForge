import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Clock,
  FileText,
  GraduationCap,
  LogIn,
  Pencil,
  Play,
  Trophy,
  UserRound,
} from "lucide-react";
import { Badge } from "@/components/ui/form";
import { startAttemptAction } from "@/lib/attempts/actions";
import { getCurrentUser } from "@/lib/auth";
import { formatMinutes } from "@/lib/format";
import { getTakePageData } from "@/lib/tests/queries";

export const metadata: Metadata = {
  title: "Take a test",
};

export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  limit: "You have used all the attempts allowed for this test.",
  draft: "This test is not published yet.",
  empty: "This test does not have any questions yet.",
  start: "Could not start the attempt. Please try again.",
  private: "This test is private.",
};

export default async function TakeTestPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const user = await getCurrentUser();
  const data = await getTakePageData(slug, user?.id ?? null);

  if (!data) notFound();

  const isOwner = user !== null && data.test.ownerId === user.id;
  const attemptsAllowed = data.settings.attemptsAllowed;
  const limitReached = attemptsAllowed !== null && data.attemptsUsed >= attemptsAllowed;
  const error = query.error ? errorMessages[query.error] : null;
  const nextPath = `/t/${slug}`;

  return (
    <div className="min-h-screen">
      <header className="border-b border-white/6">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="grid size-8 place-items-center rounded-lg bg-emerald-400/15 ring-1 ring-emerald-400/30">
              <GraduationCap className="size-4.5 text-emerald-300" aria-hidden />
            </span>
            <span className="text-[15px]">ExamForge</span>
          </Link>
          {user ? (
            <Link href="/dashboard" className="text-sm text-slate-300 transition hover:text-white">
              Dashboard
            </Link>
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(nextPath)}`}
              className="inline-flex items-center gap-1.5 text-sm text-slate-300 transition hover:text-white"
            >
              <LogIn className="size-4" /> Log in
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="emerald">Published</Badge>
          <Badge tone="neutral">{data.test.visibility}</Badge>
          {data.attemptsUsed > 0 && data.bestPercentage !== null ? (
            <Badge tone="amber">Your best: {data.bestPercentage}%</Badge>
          ) : null}
        </div>

        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
          {data.test.title}
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          {[data.test.examType, data.test.subject, data.test.difficulty]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {data.test.description ? (
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300">
            {data.test.description}
          </p>
        ) : null}

        {error ? (
          <div className="mt-5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
            {error}
          </div>
        ) : null}

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <Info
            icon={<FileText className="size-4" />}
            label="Questions"
            value={String(data.questionCount)}
          />
          <Info
            icon={<Clock className="size-4" />}
            label="Duration"
            value={formatMinutes(data.settings.durationMinutes)}
          />
          <Info
            icon={<Trophy className="size-4" />}
            label="Attempts"
            value={
              attemptsAllowed === null
                ? `${data.attemptsUsed} taken · unlimited`
                : `${data.attemptsUsed} / ${attemptsAllowed} used`
            }
          />
        </div>

        <div className="card-surface mt-6 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-100">Before you start</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-400">
            <li>Answers autosave as you go. Reloading the page resumes the same attempt.</li>
            <li>The timer is enforced by the server; the attempt submits automatically at zero.</li>
            <li>Your score, breakdown and answer review appear immediately after submitting.</li>
            {data.settings.negativeMarking ? (
              <li className="text-amber-300">
                Negative marking is on: {data.settings.negativeMarksPerWrong} mark(s) per wrong
                answer by default.
              </li>
            ) : null}
            {data.settings.revealAnswers === "never" ? (
              <li>Correct answers are hidden for this test.</li>
            ) : null}
          </ul>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {!user ? (
              <Link
                href={`/login?next=${encodeURIComponent(nextPath)}`}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-400 px-5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
              >
                <LogIn className="size-4" /> Log in to start
              </Link>
            ) : data.inProgressAttemptId ? (
              <Link
                href={`/attempts/${data.inProgressAttemptId}`}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-amber-400 px-5 text-sm font-semibold text-amber-950 transition hover:bg-amber-300"
              >
                <Play className="size-4" /> Resume attempt
              </Link>
            ) : limitReached ? (
              <p className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
                <UserRound className="size-4" /> You have used all attempts. Ask the owner for a
                retake.
              </p>
            ) : (
              <form action={startAttemptAction.bind(null, data.test.id)}>
                <button
                  type="submit"
                  data-testid="start-attempt"
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-400 px-5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
                >
                  <Play className="size-4" /> Start timed attempt
                </button>
              </form>
            )}

            {isOwner ? (
              <>
                <Link
                  href={`/dashboard/tests/${data.test.id}`}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 px-4 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5"
                >
                  Manage test <ArrowRight className="size-4" />
                </Link>
                <Link
                  href={`/dashboard/tests/${data.test.id}/edit`}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 px-4 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5"
                >
                  <Pencil className="size-4" /> Edit
                </Link>
              </>
            ) : null}
          </div>

          {!user ? (
            <p className="mt-3 text-xs text-slate-500">
              A free account is required so your attempts and scores can be saved.
            </p>
          ) : null}
        </div>
      </main>
    </div>
  );
}

function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="card-surface rounded-xl px-4 py-3">
      <p className="flex items-center gap-1.5 text-[11px] tracking-wide text-slate-500 uppercase">
        {icon} {label}
      </p>
      <p className="mt-1 text-sm font-medium text-slate-100">{value}</p>
    </div>
  );
}
