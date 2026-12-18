import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FilePlus2,
  Lock,
  Pencil,
  Play,
  Send,
  Trash2,
  Trophy,
} from "lucide-react";
import { AiGeneratedBadge } from "@/components/ai-generated-badge";
import { ShareLinkButton } from "@/components/share-link-button";
import { Badge, statusTone } from "@/components/ui/form";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { DEFAULT_TEST_SETTINGS } from "@examforge/core";
import { startAttemptAction } from "@/lib/attempts/actions";
import { requireUser } from "@/lib/auth";
import { formatDateTime, formatMinutes } from "@/lib/format";
import { cloneDraftAction, deleteTestAction } from "@/lib/tests/actions";
import {
  getAttemptsForTest,
  getEditableTestData,
  getVersionContent,
  type VersionContent,
} from "@/lib/tests/queries";

export const metadata: Metadata = {
  title: "Test details",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  draft: "Publish a version before starting an attempt.",
  empty: "Add at least one question before starting an attempt.",
  start: "Could not start the attempt. Please try again.",
  limit: "You have used all allowed attempts for this test.",
};

export default async function TestDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ published?: string; error?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const user = await requireUser();
  const data = await getEditableTestData(id, user.id);

  if (!data) notFound();

  const [draftContent, publishedContent, attempts] = await Promise.all([
    data.draft
      ? getVersionContent(data.draft.id)
      : Promise.resolve<VersionContent>({ sections: [], questions: [] }),
    data.published
      ? getVersionContent(data.published.id)
      : Promise.resolve<VersionContent>({ sections: [], questions: [] }),
    getAttemptsForTest(id, user.id),
  ]);

  const draftMarks = draftContent.questions.reduce((sum, question) => sum + question.marks, 0);
  const publishedMarks = publishedContent.questions.reduce(
    (sum, question) => sum + question.marks,
    0,
  );
  const liveSettings = { ...DEFAULT_TEST_SETTINGS, ...(data.published?.settings ?? {}) };
  const error = query.error ? errorMessages[query.error] : null;
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const shareUrl = `${appUrl}/t/${data.test.slug}`;
  const shareable = data.test.visibility !== "private" && data.test.rightsAttestedAt !== null;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/tests"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-slate-200"
        >
          <ArrowLeft className="size-3.5" /> My tests
        </Link>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
                {data.test.title}
              </h1>
              <Badge tone={statusTone(data.test.status)}>{data.test.status}</Badge>
              {data.test.aiGenerated ? <AiGeneratedBadge /> : null}
              <Badge tone="neutral">{data.test.visibility}</Badge>
              {data.draft ? <Badge tone="amber">draft v{data.draft.version}</Badge> : null}
              {data.published ? <Badge tone="emerald">live v{data.published.version}</Badge> : null}
            </div>
            {data.test.description ? (
              <p className="mt-2 max-w-2xl text-sm text-slate-400">{data.test.description}</p>
            ) : null}
            <p className="mt-2 text-xs text-slate-500">
              {[data.test.examType, data.test.subject].filter(Boolean).join(" · ") ||
                "No exam metadata"}{" "}
              · Updated {formatDateTime(data.test.updatedAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data.draft ? (
              <Link
                href={`/dashboard/tests/${id}/edit`}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
              >
                <Pencil className="size-4" /> Edit draft
              </Link>
            ) : (
              <form action={cloneDraftAction.bind(null, id)}>
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
                >
                  <FilePlus2 className="size-4" /> New version
                </button>
              </form>
            )}

            {data.published ? (
              <form action={startAttemptAction.bind(null, id)}>
                <button
                  type="submit"
                  data-testid="start-attempt"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-4 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-400/20"
                >
                  <Play className="size-4" /> Start attempt
                </button>
              </form>
            ) : null}

            {data.published ? (
              <>
                <Link
                  href={`/t/${data.test.slug}`}
                  target="_blank"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5"
                >
                  <ExternalLink className="size-4" /> View
                </Link>
                {shareable ? <ShareLinkButton url={shareUrl} /> : null}
                {shareable ? (
                  <Link
                    href={`/t/${data.test.slug}/leaderboard`}
                    target="_blank"
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 text-sm text-amber-200 transition hover:bg-amber-400/15"
                  >
                    <Trophy className="size-4" /> Leaderboard
                  </Link>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </div>

      {query.published === "1" ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="size-4" /> Published. Your test is live and ready for attempts.
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          {error}
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Questions (draft / live)"
          value={`${draftContent.questions.length} / ${publishedContent.questions.length}`}
        />
        <Stat label="Marks (draft / live)" value={`${draftMarks} / ${publishedMarks}`} />
        <Stat label="Duration" value={formatMinutes(data.test.settings.durationMinutes)} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card-surface rounded-xl p-5">
          <div className="flex items-center gap-2">
            <Pencil className="size-4 text-amber-300" />
            <h2 className="text-sm font-semibold text-slate-100">Draft</h2>
          </div>
          {data.draft ? (
            <>
              <p className="mt-2 text-sm text-slate-400">
                Version {data.draft.version} · {draftContent.questions.length} questions ·{" "}
                {draftMarks} marks
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Unpublished. Publish from the Review Studio to make it live.
              </p>
              <Link
                href={`/dashboard/tests/${id}/edit`}
                className="mt-4 inline-flex items-center gap-1.5 text-sm text-emerald-300 hover:text-emerald-200"
              >
                Continue editing <ArrowRight className="size-4" />
              </Link>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-slate-400">
                No unpublished edits. The published version is immutable, so create a new draft to
                change questions.
              </p>
              <form action={cloneDraftAction.bind(null, id)} className="mt-4">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-200 transition hover:border-white/30 hover:bg-white/5"
                >
                  <FilePlus2 className="size-3.5" /> Create new draft version
                </button>
              </form>
            </>
          )}
        </div>

        <div className="card-surface rounded-xl p-5">
          <div className="flex items-center gap-2">
            <Send className="size-4 text-emerald-300" />
            <h2 className="text-sm font-semibold text-slate-100">Live version</h2>
          </div>
          {data.published ? (
            <>
              <p className="mt-2 text-sm text-slate-400">
                Version {data.published.version} · {publishedContent.questions.length} questions ·{" "}
                {publishedMarks} marks
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Published {formatDateTime(data.published.publishedAt)}. Attempts are snapshotted
                against this version.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/t/${data.test.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-200 transition hover:border-white/30 hover:bg-white/5"
                >
                  <ExternalLink className="size-3.5" /> Public page
                </Link>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/8 px-3 py-2 text-xs text-slate-500">
                  <Clock className="size-3.5" />
                  {liveSettings.attemptsAllowed === null
                    ? "Unlimited attempts"
                    : `${liveSettings.attemptsAllowed} attempt(s) allowed`}
                </span>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-400">
                <Lock className="size-3.5" /> Not published yet.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Publish a version to take this test and get an auto-scored result.
              </p>
            </>
          )}
        </div>
      </section>

      <section className="card-surface rounded-xl p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-100">Your attempts</h2>
          <Link
            href="/dashboard/attempts"
            className="text-xs text-slate-400 transition hover:text-slate-200"
          >
            All attempts
          </Link>
        </div>

        {attempts.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No attempts yet. Start one from the published version.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-white/6">
            {attempts.slice(0, 8).map((attempt) => (
              <li
                key={attempt.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div>
                  <Link
                    href={
                      attempt.status === "in_progress"
                        ? `/attempts/${attempt.id}`
                        : `/attempts/${attempt.id}/results`
                    }
                    className="text-slate-200 hover:text-white"
                  >
                    {formatDateTime(attempt.startedAt)}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {attempt.status} · {attempt.correctCount} correct · {attempt.wrongCount} wrong ·{" "}
                    {attempt.unansweredCount} skipped
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-slate-200">
                    {attempt.status === "in_progress" ? "—" : `${attempt.percentage}%`}
                  </span>
                  {attempt.status === "in_progress" ? (
                    <Link href={`/attempts/${attempt.id}`} className="text-xs text-amber-300">
                      Resume
                    </Link>
                  ) : (
                    <Link
                      href={`/attempts/${attempt.id}/results`}
                      className="text-xs text-emerald-300"
                    >
                      Results
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-red-400/20 bg-red-400/5 p-5">
        <h2 className="text-sm font-semibold text-red-200">Danger zone</h2>
        <p className="mt-1 text-xs text-slate-400">
          Deleting hides the test and its public page. Existing attempts remain in your history.
        </p>
        <div className="mt-3">
          <ConfirmSubmit
            action={deleteTestAction.bind(null, id)}
            message="Delete this test? The public page will stop working. This cannot be undone from the UI."
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/30 px-3 py-2 text-xs text-red-200 transition hover:bg-red-400/10"
          >
            <Trash2 className="size-3.5" /> Delete test
          </ConfirmSubmit>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card-surface rounded-xl px-4 py-4">
      <p className="text-xs tracking-wide text-slate-500 uppercase">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-100">{value}</p>
    </div>
  );
}
