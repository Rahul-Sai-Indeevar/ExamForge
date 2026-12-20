import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Clock,
  FileText,
  Flag,
  ListOrdered,
  LogIn,
  Pencil,
  Play,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";
import { AiGeneratedBadge } from "@/components/ai-generated-badge";
import { PublicHeader } from "@/components/public-header";
import { SimilarTests } from "@/components/recommendations/similar-tests";
import { ShareLinkButton } from "@/components/share-link-button";
import { TestRating } from "@/components/test-rating";
import { Badge } from "@/components/ui/form";
import { startAttemptAction } from "@/lib/attempts/actions";
import { getCurrentUser } from "@/lib/auth";
import { REPORT_REASONS } from "@/lib/community/reasons";
import { reportTestAction } from "@/lib/community/actions";
import { getSharedTestMetadata } from "@/lib/discovery/queries";
import { formatDuration, formatMinutes } from "@/lib/format";
import { getTestCommunityStats, getTestLeaderboard } from "@/lib/leaderboards/queries";
import { getProfile } from "@/lib/queries";
import { getTestRatingSummary } from "@/lib/ratings/queries";
import { getSimilarTestsForTest } from "@/lib/recommendations/queries";
import { getTakePageData } from "@/lib/tests/queries";

export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  limit: "You have used all the attempts allowed for this test.",
  draft: "This test is not published yet.",
  empty: "This test does not have any questions yet.",
  start: "Could not start the attempt. Please try again.",
  private: "This test is private.",
  report: "Choose a report reason and try again.",
  report_owner: "You cannot report your own test.",
  rate_limit: "Too many requests in a short time. Please wait a few minutes and try again.",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const test = await getSharedTestMetadata(slug);

  if (
    !test ||
    test.status !== "published" ||
    test.visibility === "private" ||
    !test.rightsAttestedAt
  ) {
    return {
      title: "Take a test",
      robots: { index: false, follow: false },
    };
  }

  const sharePath = `/t/${slug}`;
  const description =
    test.description ||
    `Attempt ${test.title} as a timed mock test with an instant score, answer review and leaderboard.`;
  const indexable = test.visibility === "public";

  return {
    title: test.title,
    description,
    alternates: { canonical: sharePath },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: {
      title: test.title,
      description,
      url: sharePath,
      type: "article",
      images: [
        {
          url: `/t/${slug}/opengraph-image`,
          width: 1200,
          height: 630,
          alt: test.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: test.title,
      description,
    },
  };
}

export default async function TakeTestPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ error?: string; reported?: string }>;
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
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const shareUrl = `${appUrl}${nextPath}`;

  const [owner, community, leaderboard, rating, similarTests] = await Promise.all([
    getProfile(data.test.ownerId),
    getTestCommunityStats(data.test.id),
    getTestLeaderboard(data.test.id, data.version.id, user?.id ?? null, 5),
    getTestRatingSummary(data.test.id, user?.id ?? null),
    getSimilarTestsForTest({
      test: data.test,
      userId: user?.id ?? null,
      limit: 3,
    }),
  ]);

  return (
    <div className="min-h-screen">
      <PublicHeader signedIn={Boolean(user)} />

      <main id="main-content" className="mx-auto max-w-4xl px-5 py-10 sm:py-14">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="emerald">Published</Badge>
          {data.test.aiGenerated ? <AiGeneratedBadge /> : null}
          <Badge tone="neutral">{data.test.visibility}</Badge>
          <Badge tone="neutral">Version {data.version.version}</Badge>
          {data.test.difficulty ? <Badge tone="amber">{data.test.difficulty}</Badge> : null}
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
          {" · "}by {owner?.displayName ?? "ExamForge creator"}{" "}
          <span className="text-slate-600">@{owner?.username ?? "creator"}</span>
        </p>
        {data.test.description ? (
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300">
            {data.test.description}
          </p>
        ) : null}

        {data.test.aiGenerated ? (
          <p
            data-testid="ai-generated-disclosure"
            className="mt-4 max-w-2xl rounded-lg border border-violet-400/20 bg-violet-400/8 px-3 py-2 text-xs leading-relaxed text-violet-100/85"
          >
            AI-generated practice test. Questions, answer keys and explanations were model-generated
            and may contain mistakes. Report the test if you spot an error.
          </p>
        ) : null}

        {data.test.tags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {data.test.tags.map((tag) => (
              <Link
                key={tag}
                href={`/discover?tag=${encodeURIComponent(tag)}`}
                className="rounded-full border border-white/8 bg-black/20 px-2.5 py-1 text-[10px] text-slate-400 transition hover:border-emerald-400/30 hover:text-emerald-200"
              >
                {tag}
              </Link>
            ))}
          </div>
        ) : null}

        {query.reported === "1" ? (
          <div
            className="mt-5 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200"
            data-testid="report-submitted"
          >
            Thanks. This test has been reported for review.
          </div>
        ) : null}

        {error ? (
          <div className="mt-5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
            {error}
          </div>
        ) : null}

        <TestRating
          testId={data.test.id}
          summary={rating}
          canRate={Boolean(user) && !isOwner}
          signedIn={Boolean(user)}
          loginHref={`/login?next=${encodeURIComponent(nextPath)}`}
        />

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            value={String(community.attemptCount)}
          />
          <Info
            icon={<Users className="size-4" />}
            label="Participants"
            value={String(community.participantCount)}
          />
        </div>

        <div className="glow-frame card-surface mt-6 rounded-xl p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <span className="grid size-7 place-items-center rounded-lg bg-emerald-400/10 ring-1 ring-emerald-400/20">
              <Clock className="size-4 text-emerald-300" aria-hidden />
            </span>
            Before you start
          </h2>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-400">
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
                className="btn-glow btn-sheen inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-400 px-5 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
              >
                <LogIn className="size-4" /> Log in to start
              </Link>
            ) : data.inProgressAttemptId ? (
              <Link
                href={`/attempts/${data.inProgressAttemptId}`}
                className="btn-sheen inline-flex h-11 items-center gap-2 rounded-lg bg-amber-400 px-5 text-sm font-semibold text-amber-950 shadow-[0_10px_28px_-12px_rgba(251,191,36,0.6)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-amber-300"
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
                  className="btn-glow btn-sheen inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-400 px-5 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
                >
                  <Play className="size-4" /> Start timed attempt
                </button>
              </form>
            )}

            {isOwner ? (
              <>
                <Link
                  href={`/dashboard/tests/${data.test.id}`}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 px-4 text-sm text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/5"
                >
                  Manage test <ArrowRight className="size-4" />
                </Link>
                <Link
                  href={`/dashboard/tests/${data.test.id}/edit`}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 px-4 text-sm text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/5"
                >
                  <Pencil className="size-4" /> Edit
                </Link>
              </>
            ) : null}
          </div>

          <div className="mt-4 flex flex-wrap items-start gap-2">
            <ShareLinkButton url={shareUrl} label="Share test" />
            {user && !isOwner ? (
              <details className="rounded-lg border border-white/10 bg-black/20">
                <summary className="inline-flex h-10 cursor-pointer list-none items-center gap-2 px-3 text-sm text-slate-300 transition hover:text-white">
                  <Flag className="size-4" /> Report test
                </summary>
                <form
                  action={reportTestAction.bind(null, data.test.id)}
                  className="w-[min(22rem,calc(100vw-3rem))] space-y-3 border-t border-white/8 p-3"
                >
                  <label className="block space-y-1">
                    <span className="text-[10px] font-medium tracking-wide text-slate-500 uppercase">
                      Reason
                    </span>
                    <select
                      name="reason"
                      required
                      className="h-10 w-full rounded-lg border border-white/10 bg-black/30 px-3 text-sm text-slate-100 outline-none focus:border-emerald-400/50"
                    >
                      {REPORT_REASONS.map((reason) => (
                        <option key={reason.value} value={reason.value}>
                          {reason.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-medium tracking-wide text-slate-500 uppercase">
                      Details
                    </span>
                    <textarea
                      name="details"
                      rows={3}
                      maxLength={1000}
                      placeholder="Optional context for the moderator"
                      className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-emerald-400/50"
                    />
                  </label>
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center rounded-lg bg-amber-400 px-3 text-xs font-semibold text-amber-950 transition hover:bg-amber-300"
                  >
                    Submit report
                  </button>
                </form>
              </details>
            ) : null}
          </div>

          {!user ? (
            <p className="mt-3 text-xs text-slate-500">
              A free account is required so your attempts and scores can be saved.
            </p>
          ) : null}
        </div>

        <section className="card-surface mt-4 rounded-xl p-5" data-testid="test-leaderboard-teaser">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Trophy className="size-4 text-amber-300" /> Top scores
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Version {data.version.version} · best attempt per user. Faster time breaks a tie.
              </p>
            </div>
            <Link
              href={`/t/${slug}/leaderboard?version=${data.version.version}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 transition hover:text-emerald-200"
            >
              Full leaderboard <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {leaderboard.entries.length === 0 ? (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-white/6 bg-black/20 px-3 py-3 text-sm text-slate-400">
              <ListOrdered className="size-4 text-slate-500" />
              No completed attempts yet. Be the first to set a score.
            </div>
          ) : (
            <ol className="mt-4 divide-y divide-white/6">
              {leaderboard.entries.map((entry) => (
                <li key={entry.userId} className="flex items-center gap-3 py-2.5">
                  <span
                    className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                      entry.rank === 1
                        ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/30"
                        : "bg-white/5 text-slate-400"
                    }`}
                  >
                    {entry.rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-200">
                      {entry.displayName}
                      {entry.isCurrentUser ? (
                        <span className="ml-2 text-[10px] text-emerald-300">You</span>
                      ) : null}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">@{entry.username}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-slate-100">{entry.bestPercentage}%</p>
                    <p className="text-[10px] text-slate-500">
                      {formatDuration(entry.durationSeconds)} · {entry.attemptCount} attempt
                      {entry.attemptCount === 1 ? "" : "s"}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className="mt-4">
          <SimilarTests
            tests={similarTests}
            seedTitle={data.test.title}
            heading="Similar public tests"
            context="browsing"
          />
        </div>
      </main>
    </div>
  );
}

function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="card-surface spotlight-card rounded-xl px-4 py-3 transition-colors duration-200 hover:border-emerald-400/20">
      <p className="flex items-center gap-1.5 text-[11px] tracking-wide text-slate-500 uppercase">
        <span className="text-emerald-300" aria-hidden>
          {icon}
        </span>{" "}
        {label}
      </p>
      <p className="mt-1 text-sm font-medium text-slate-100">{value}</p>
    </div>
  );
}
