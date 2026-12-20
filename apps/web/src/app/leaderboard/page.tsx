import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Info, Medal, Sparkles, Trophy, Users } from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { Badge } from "@/components/ui/form";
import { getCurrentUser } from "@/lib/auth";
import { getGlobalLeaderboard, getGlobalLeaderboardProgress } from "@/lib/leaderboards/queries";
import { getProfile } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Global leaderboard",
  description:
    "Top ExamForge students ranked by XP from percentile points across public mock tests.",
  alternates: { canonical: "/leaderboard" },
};

export const dynamic = "force-dynamic";

export default async function GlobalLeaderboardPage() {
  const user = await getCurrentUser();
  const [rows, progress, profile] = await Promise.all([
    getGlobalLeaderboard(user?.id ?? null, 50),
    user ? getGlobalLeaderboardProgress(user.id) : Promise.resolve(0),
    user ? getProfile(user.id) : Promise.resolve(null),
  ]);

  return (
    <div className="min-h-screen">
      <PublicHeader signedIn={Boolean(user)} active="leaderboard" />

      <main id="main-content" className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold tracking-widest text-amber-300 uppercase">
              <Trophy className="size-4" aria-hidden /> Global leaderboard
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
              Ranked by <span className="text-gradient">percentile points.</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">
              Each public test awards XP based on where your best attempt ranks. The board only
              includes students with at least three public tests.
            </p>
          </div>
          <Link
            href="/discover"
            className="btn-sheen inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 px-4 text-sm text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-400/35 hover:bg-amber-400/10"
          >
            Find a test <ArrowRight className="size-4" />
          </Link>
        </div>

        {user ? (
          <div className="glow-frame card-surface mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-slate-500">Your progress</p>
              <p className="mt-0.5 text-sm font-medium text-slate-200">
                {progress} of 3 public tests completed
                {profile ? (
                  <span className="ml-2 text-xs text-slate-500">@{profile.username}</span>
                ) : null}
              </p>
              <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/8">
                <div
                  className="shimmer-bar h-full rounded-full transition-[width] duration-700"
                  style={{ width: `${Math.min(100, (progress / 3) * 100)}%` }}
                />
              </div>
            </div>
            {progress >= 3 ? (
              <Badge tone="emerald">Qualified</Badge>
            ) : (
              <Badge tone="amber">Need {3 - progress} more</Badge>
            )}
          </div>
        ) : null}

        <div className="card-surface mt-4 overflow-hidden rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/6 bg-white/[0.02] px-5 py-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <span className="grid size-7 place-items-center rounded-lg bg-amber-400/10 ring-1 ring-amber-400/20">
                <Medal className="size-4 text-amber-300" />
              </span>
              Top scorers
            </h2>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Users className="size-3.5" /> {rows.length} ranked student
              {rows.length === 1 ? "" : "s"}
            </span>
          </div>

          {rows.length === 0 ? (
            <div className="px-6 py-14 text-center" data-testid="global-leaderboard-empty">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-amber-400/20 bg-amber-400/10 shadow-[0_0_34px_-16px_rgba(251,191,36,0.65)]">
                <Sparkles className="size-7 text-amber-300/80" />
              </span>
              <h3 className="mt-3 text-base font-semibold text-slate-100">
                No qualified students yet
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
                Attempt three different public tests to enter the global board. Your best result on
                each test counts once.
              </p>
              <Link
                href="/discover"
                className="btn-glow btn-sheen mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
              >
                Browse public tests <ArrowRight className="size-4" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto" data-testid="global-leaderboard">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-black/20 text-[10px] tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Rank</th>
                    <th className="px-4 py-2.5 font-medium">Student</th>
                    <th className="px-4 py-2.5 text-right font-medium">XP</th>
                    <th className="px-4 py-2.5 text-right font-medium">Public tests</th>
                    <th className="px-4 py-2.5 text-right font-medium">Average best</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {rows.map((row) => (
                    <tr
                      key={row.userId}
                      className={
                        row.isCurrentUser
                          ? "bg-emerald-400/[0.07]"
                          : "transition-colors hover:bg-white/[0.04]"
                      }
                    >
                      <td className="px-4 py-3">
                        <span
                          className={`grid size-7 place-items-center rounded-full text-xs font-semibold ${
                            row.rank === 1
                              ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/30"
                              : row.rank <= 3
                                ? "bg-sky-400/15 text-sky-200 ring-1 ring-sky-400/25"
                                : "bg-white/5 text-slate-400"
                          }`}
                        >
                          {row.rank}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-200">
                          {row.displayName}
                          {row.isCurrentUser ? (
                            <span className="ml-2 text-[10px] text-emerald-300">You</span>
                          ) : null}
                        </p>
                        <p className="text-xs text-slate-500">@{row.username}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-300">
                        {row.xp}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">{row.testsCount}</td>
                      <td className="px-4 py-3 text-right text-slate-300">
                        {row.averagePercentage}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-sky-400/15 bg-sky-400/[0.04] px-4 py-3 text-xs text-slate-400">
          <Info className="mt-0.5 size-4 shrink-0 text-sky-300" />
          <p>
            XP is the sum of percentile points across your best attempt on each public test. Higher
            scores rank better, and faster time breaks ties. Private and unlisted tests do not count
            towards the global board.
          </p>
        </div>
      </main>
    </div>
  );
}
