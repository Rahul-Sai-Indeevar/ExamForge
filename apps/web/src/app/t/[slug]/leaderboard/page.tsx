import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock, Medal, Trophy, Users } from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { ShareLinkButton } from "@/components/share-link-button";
import { Badge } from "@/components/ui/form";
import { getCurrentUser } from "@/lib/auth";
import { getSharedTestMetadata } from "@/lib/discovery/queries";
import { formatDuration, formatShortDate } from "@/lib/format";
import { getTestCommunityStats, getTestLeaderboard } from "@/lib/leaderboards/queries";
import { listPublishedTestVersions } from "@/lib/tests/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const test = await getSharedTestMetadata(slug);

  return {
    title: test ? `${test.title} leaderboard` : "Test leaderboard",
    robots: { index: false, follow: true },
  };
}

export default async function TestLeaderboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const [test, user] = await Promise.all([getSharedTestMetadata(slug), getCurrentUser()]);

  if (!test || test.status !== "published") notFound();

  const isOwner = user !== null && test.ownerId === user.id;
  if (test.visibility === "private" && !isOwner) notFound();
  if (!test.rightsAttestedAt && !isOwner) notFound();

  const versions = await listPublishedTestVersions(test.id);
  if (versions.length === 0) notFound();

  const requestedVersion = Number.parseInt(query.version ?? "", 10);
  const activeVersion =
    versions.find((version) => version.version === requestedVersion) ?? versions[0]!;
  const latestVersion = versions[0]!;

  const [leaderboard, community] = await Promise.all([
    getTestLeaderboard(test.id, activeVersion.id, user?.id ?? null, 50),
    getTestCommunityStats(test.id),
  ]);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

  return (
    <div className="min-h-screen">
      <PublicHeader signedIn={Boolean(user)} />

      <main id="main-content" className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
        <Link
          href={`/t/${slug}`}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-slate-200"
        >
          <ArrowLeft className="size-3.5" /> Back to test
        </Link>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold tracking-widest text-amber-300 uppercase">
              <Trophy className="size-4" aria-hidden /> Test leaderboard
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
              {test.title}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              by {test.ownerName} <span className="text-slate-600">@{test.ownerUsername}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ShareLinkButton url={`${appUrl}/t/${slug}`} label="Share test" />
            <Link
              href={`/t/${slug}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
            >
              Attempt test <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2" data-testid="leaderboard-version">
          <Badge tone="amber">{leaderboard.total} ranked</Badge>
          <Badge>{community.attemptCount} attempts</Badge>
          <Badge>{community.participantCount} participants</Badge>
          <Badge tone="neutral">Version {activeVersion.version}</Badge>
          <Badge tone="neutral">Best attempt per user</Badge>
        </div>

        {versions.length > 1 ? (
          <form method="get" className="mt-3 flex flex-wrap items-end gap-2">
            <label className="block space-y-1">
              <span className="block text-[10px] font-medium tracking-wide text-slate-500 uppercase">
                Leaderboard version
              </span>
              <select
                name="version"
                defaultValue={String(activeVersion.version)}
                className="h-10 rounded-lg border border-white/10 bg-black/30 px-3 text-sm text-slate-100 outline-none focus:border-emerald-400/50"
              >
                {versions.map((version) => (
                  <option key={version.id} value={version.version}>
                    Version {version.version}
                    {version.version === latestVersion.version ? " (current)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-lg border border-white/15 px-4 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5"
            >
              View board
            </button>
          </form>
        ) : null}

        {activeVersion.version !== latestVersion.version ? (
          <div className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] px-4 py-3 text-xs text-amber-200">
            You are viewing the archived board for version {activeVersion.version}. The current
            version is {latestVersion.version}.
          </div>
        ) : null}

        <div
          className="card-surface mt-4 overflow-hidden rounded-xl"
          data-testid="test-leaderboard"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/6 px-5 py-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Medal className="size-4 text-amber-300" /> Rankings
            </h2>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Users className="size-3.5" /> Top 50 · version {activeVersion.version}
            </span>
          </div>

          {leaderboard.entries.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <Trophy className="mx-auto size-8 text-slate-600" />
              <h3 className="mt-3 text-base font-semibold text-slate-100">No scores yet</h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
                Complete an attempt to become the first entry on this leaderboard.
              </p>
              <Link
                href={`/t/${slug}`}
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
              >
                Start the test <ArrowRight className="size-4" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-black/20 text-[10px] tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Rank</th>
                    <th className="px-4 py-2.5 font-medium">Student</th>
                    <th className="px-4 py-2.5 text-right font-medium">Best score</th>
                    <th className="px-4 py-2.5 text-right font-medium">Percentage</th>
                    <th className="px-4 py-2.5 text-right font-medium">Time</th>
                    <th className="px-4 py-2.5 text-right font-medium">Attempts</th>
                    <th className="px-4 py-2.5 text-right font-medium">Achieved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {leaderboard.entries.map((entry) => (
                    <tr
                      key={entry.userId}
                      className={entry.isCurrentUser ? "bg-emerald-400/6" : "hover:bg-white/3"}
                    >
                      <td className="px-4 py-3">
                        <span
                          className={`grid size-7 place-items-center rounded-full text-xs font-semibold ${
                            entry.rank === 1
                              ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/30"
                              : entry.rank <= 3
                                ? "bg-sky-400/15 text-sky-200 ring-1 ring-sky-400/25"
                                : "bg-white/5 text-slate-400"
                          }`}
                        >
                          {entry.rank}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-200">
                          {entry.displayName}
                          {entry.isCurrentUser ? (
                            <span className="ml-2 text-[10px] text-emerald-300">You</span>
                          ) : null}
                        </p>
                        <p className="text-xs text-slate-500">@{entry.username}</p>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">{entry.bestScore}</td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-300">
                        {entry.bestPercentage}%
                      </td>
                      <td className="px-4 py-3 text-right text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" /> {formatDuration(entry.durationSeconds)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-400">{entry.attemptCount}</td>
                      <td className="px-4 py-3 text-right text-slate-500">
                        {formatShortDate(entry.achievedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {leaderboard.currentEntry && leaderboard.currentEntry.rank > 50 ? (
          <div className="card-surface mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
            <p className="text-sm text-slate-300">
              Your best is ranked #{leaderboard.currentEntry.rank} with{" "}
              {leaderboard.currentEntry.bestPercentage}%.
            </p>
            <Link
              href={`/t/${slug}`}
              className="inline-flex items-center gap-1 text-xs text-emerald-300 transition hover:text-emerald-200"
            >
              Try to improve <ArrowRight className="size-3.5" />
            </Link>
          </div>
        ) : null}

        <p className="mt-4 text-xs text-slate-500">
          Only the best graded attempt per student on version {activeVersion.version} counts. A
          faster total time breaks a percentage tie, followed by the earlier achievement.
        </p>
      </main>
    </div>
  );
}
