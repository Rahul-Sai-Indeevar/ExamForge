import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Circle,
  Database,
  FileUp,
  Sparkles,
  Trophy,
  UserCheck,
} from "lucide-react";
import { displayNameFor, requireUser } from "@/lib/auth";
import { createTestAction } from "@/lib/tests/actions";
import { getDashboardStats, getProfile } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();
  const [profile, stats] = await Promise.all([getProfile(user.id), getDashboardStats(user.id)]);

  const name = profile?.displayName ?? displayNameFor(user);
  const firstName = name.split(" ")[0] ?? name;
  const databaseReady = stats !== null;

  const checklist = [
    {
      label: "Account created",
      detail: user.email ?? "Signed in",
      done: true,
      icon: UserCheck,
    },
    {
      label: "Profile provisioned",
      detail: profile ? `@${profile.username}` : "Waiting for the signup trigger",
      done: Boolean(profile),
      icon: Sparkles,
    },
    {
      label: "Database connected",
      detail: databaseReady ? "14 tables migrated, RLS active" : "DATABASE_URL not reachable",
      done: databaseReady,
      icon: Database,
    },
    {
      label: "Import a question paper",
      detail:
        stats && stats.testsCreated > 0
          ? `${stats.testsCreated} test${stats.testsCreated === 1 ? "" : "s"} in your library`
          : "Upload a typed PDF or create a test manually",
      done: Boolean(stats && stats.testsCreated > 0),
      icon: FileUp,
    },
    {
      label: "Take a timed attempt",
      detail:
        stats && stats.attemptsTaken > 0
          ? `${stats.attemptsTaken} attempt${stats.attemptsTaken === 1 ? "" : "s"} recorded`
          : "Publish a test, then start the timer",
      done: Boolean(stats && stats.attemptsTaken > 0),
      icon: Trophy,
    },
  ];

  const completedSteps = checklist.filter((item) => item.done).length;
  const completionPercentage = Math.round((completedSteps / checklist.length) * 100);

  return (
    <div className="space-y-8">
      <header className="glow-frame card-surface spotlight-card relative rounded-2xl px-5 py-6 sm:px-6">
        <div
          className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-emerald-400/12 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-violet-400/10 blur-3xl"
          aria-hidden
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200 shadow-[0_0_30px_-12px_rgba(52,211,153,0.8)]">
              <span className="status-pulse" aria-hidden />
              Phase 9 · Launch hardening live
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
              Welcome, <span className="text-gradient">{firstName}</span>.
            </h1>
            <p className="mt-2 max-w-2xl text-slate-400">
              Import a question-paper PDF, generate a test from a topic prompt, or build one by
              hand. Take a timed attempt, then use section, difficulty, topic and activity analytics
              to decide what to practise next.
            </p>
          </div>
          <Link
            href="/dashboard/analytics"
            className="btn-sheen inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-4 text-sm font-semibold text-emerald-200 transition-all duration-200 hover:-translate-y-0.5 hover:bg-emerald-400/15"
          >
            <BarChart3 className="size-4" aria-hidden />
            Open analytics
          </Link>
        </div>
      </header>

      {!databaseReady ? (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          The dashboard could not reach the database. Check <code>DATABASE_URL</code> and restart
          the dev server.
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          accent="emerald"
          label="Tests created"
          value={stats ? String(stats.testsCreated) : "—"}
        />
        <StatCard
          accent="sky"
          label="Attempts taken"
          value={stats ? String(stats.attemptsTaken) : "—"}
        />
        <StatCard
          accent="amber"
          label="Best score"
          value={
            stats?.bestPercentage !== null && stats?.bestPercentage !== undefined
              ? `${Math.round(stats.bestPercentage)}%`
              : "—"
          }
          hint="Across graded attempts"
        />
        <StatCard accent="violet" label="Global rank" value="—" hint="Needs 3 tests" />
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="card-surface rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="size-4.5 text-emerald-300" aria-hidden />
              <h2 className="text-sm font-semibold text-slate-100">Setup checklist</h2>
            </div>
            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
              {completedSteps} / {checklist.length} complete
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/8">
            <div
              className="shimmer-bar h-full rounded-full transition-[width] duration-700"
              style={{ width: `${completionPercentage}%` }}
            />
          </div>

          <ul className="mt-4 space-y-3">
            {checklist.map(({ label, detail, done, icon: Icon }) => (
              <li key={label} className="flex items-start gap-3">
                {done ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />
                ) : (
                  <Circle className="mt-0.5 size-4 shrink-0 text-slate-600" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className={done ? "text-sm text-slate-200" : "text-sm text-slate-400"}>
                    {label}
                  </p>
                  <p className="truncate text-xs text-slate-500">{detail}</p>
                </div>
                <Icon className="mt-0.5 size-4 shrink-0 text-slate-600" aria-hidden />
              </li>
            ))}
          </ul>
        </div>

        <div className="glow-frame card-surface card-lift flex flex-col rounded-xl p-5">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-emerald-400/10 ring-1 ring-emerald-400/20">
              <FileUp className="size-4 text-sky-300" aria-hidden />
            </span>
            <h2 className="text-sm font-semibold text-slate-100">Create or import a test</h2>
          </div>
          <p className="mt-4 flex-1 text-sm text-slate-400">
            Upload a question-paper PDF, describe a topic for AI generation, or start from a blank
            test and use the same Review Studio for every question.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <form action={createTestAction}>
              <button
                type="submit"
                data-testid="new-test"
                className="btn-glow btn-sheen inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
              >
                <FileUp className="size-4" aria-hidden />
                New test
              </button>
            </form>
            <Link
              href="/dashboard/generate"
              className="btn-sheen inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-violet-400/25 bg-violet-400/10 px-4 text-sm font-semibold text-violet-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-400/40 hover:bg-violet-400/15"
            >
              <Sparkles className="size-4" aria-hidden />
              Generate with AI
            </Link>
            <Link
              href="/dashboard/import"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-sm text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/5"
            >
              Import a PDF
            </Link>
          </div>

          <Link
            href="https://github.com/Rahul-Sai-Indeevar/ExamForge/blob/main/ROADMAP.md"
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-slate-200"
          >
            See the roadmap
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </section>

      <section className="card-surface rounded-xl p-5">
        <div className="flex items-center gap-2">
          <Trophy className="size-4.5 text-amber-300" aria-hidden />
          <h2 className="text-sm font-semibold text-slate-100">What is live and next</h2>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            {
              phase: "Phase 7.5 live",
              detail:
                "Reliable PDF import queue, vision parsing, verification and timed review handoff",
              dot: "bg-emerald-400",
              border: "border-emerald-400/15",
            },
            {
              phase: "Phase 8 live",
              detail:
                "Topic-to-test AI generation with difficulty and duration targets, review and quotas",
              dot: "bg-emerald-400",
              border: "border-emerald-400/15",
            },
            {
              phase: "Phase 9 live",
              detail:
                "Password recovery, legal pages, moderation queue, rate limits, telemetry, PWA and offline attempt backup",
              dot: "bg-emerald-400",
              border: "border-emerald-400/15",
            },
          ].map(({ phase, detail, dot, border }) => (
            <div
              key={phase}
              className={`group rounded-lg border bg-black/20 p-3 transition-colors duration-200 hover:bg-white/[0.04] ${border}`}
            >
              <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-200 uppercase">
                <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />
                {phase}
              </p>
              <p className="mt-1 text-sm text-slate-400">{detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

const statAccents = {
  emerald: "bg-emerald-400/18",
  sky: "bg-sky-400/18",
  amber: "bg-amber-400/18",
  violet: "bg-violet-400/18",
} as const;

function StatCard({
  label,
  value,
  hint,
  accent = "emerald",
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: keyof typeof statAccents;
}) {
  return (
    <div className="card-surface card-lift spotlight-card relative rounded-xl px-4 py-4">
      <span
        className={`pointer-events-none absolute -top-10 -right-8 size-28 rounded-full blur-2xl ${statAccents[accent]}`}
        aria-hidden
      />
      <p className="relative text-xs tracking-wide text-slate-500 uppercase">{label}</p>
      <p className="relative mt-1 text-2xl font-semibold text-slate-100">{value}</p>
      {hint ? <p className="relative mt-0.5 text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}
