import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  FileText,
  ListChecks,
  Plus,
  Sparkles,
  Trophy,
  Upload,
} from "lucide-react";
import { AiGeneratedBadge } from "@/components/ai-generated-badge";
import { Badge, statusTone } from "@/components/ui/form";
import { requireUser } from "@/lib/auth";
import { formatDate, formatMinutes } from "@/lib/format";
import { createTestAction } from "@/lib/tests/actions";
import { listOwnedTests } from "@/lib/tests/queries";

export const metadata: Metadata = {
  title: "My tests",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function TestsPage() {
  const user = await requireUser();
  const tests = await listOwnedTests(user.id);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
            My <span className="text-gradient">tests</span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Build a test by hand, import a question-paper PDF or generate one from a topic.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/import"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/5"
          >
            <Upload className="size-4" /> Import PDF
          </Link>
          <Link
            href="/dashboard/generate"
            data-testid="generate-test-link"
            className="btn-sheen inline-flex h-10 items-center gap-2 rounded-lg border border-violet-400/25 bg-violet-400/10 px-3 text-sm font-semibold text-violet-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-400/40 hover:bg-violet-400/15"
          >
            <Sparkles className="size-4" /> Generate with AI
          </Link>
          <form action={createTestAction}>
            <button
              type="submit"
              data-testid="new-test"
              className="btn-glow btn-sheen inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
            >
              <Plus className="size-4" /> New test
            </button>
          </form>
        </div>
      </header>

      {tests.length === 0 ? (
        <div className="card-surface rounded-xl px-6 py-12 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-white/8 bg-white/[0.03]">
            <FileText className="size-7 text-emerald-300/70" aria-hidden />
          </span>
          <h2 className="mt-3 text-base font-semibold text-slate-100">No tests yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
            Create a test manually or upload a typed PDF with a text layer. The importer extracts
            questions, options and the answer key, then opens the Review Studio.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <form action={createTestAction}>
              <button
                type="submit"
                className="btn-glow btn-sheen inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300"
              >
                <Plus className="size-4" /> Create a test
              </button>
            </form>
            <Link
              href="/dashboard/import"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 px-4 text-sm text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/5"
            >
              <Upload className="size-4" /> Upload a PDF
            </Link>
            <Link
              href="/dashboard/generate"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-violet-400/25 bg-violet-400/10 px-4 text-sm font-semibold text-violet-200 transition-all duration-200 hover:-translate-y-0.5 hover:bg-violet-400/15"
            >
              <Sparkles className="size-4" /> Generate with AI
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {tests.map((test) => (
            <article
              key={test.id}
              className="card-surface card-lift spotlight-card group flex flex-col rounded-xl p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={`/dashboard/tests/${test.id}`}
                    className="line-clamp-2 text-base font-semibold text-slate-100 transition hover:text-emerald-100"
                  >
                    {test.title}
                  </Link>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {[test.examType, test.subject].filter(Boolean).join(" · ") ||
                      "No exam metadata"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={statusTone(test.status)}>{test.status}</Badge>
                  {test.aiGenerated ? <AiGeneratedBadge /> : null}
                  {test.hasDraft ? <Badge tone="amber">unpublished edits</Badge> : null}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <TestStat icon={ListChecks} label="Questions" value={String(test.questionCount)} />
                <TestStat
                  icon={Clock}
                  label="Duration"
                  value={formatMinutes(test.settings.durationMinutes)}
                />
                <TestStat
                  icon={Trophy}
                  label="Best"
                  value={test.bestPercentage === null ? "—" : `${test.bestPercentage}%`}
                />
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/6 pt-3 text-xs text-slate-500">
                <span>
                  {test.attemptCount} attempt{test.attemptCount === 1 ? "" : "s"} · updated{" "}
                  {formatDate(test.updatedAt)}
                </span>
                <Link
                  href={`/dashboard/tests/${test.id}`}
                  className="inline-flex items-center gap-1 text-slate-300 transition hover:text-emerald-200"
                >
                  Open{" "}
                  <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function TestStat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Clock;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-white/6 bg-black/20 px-2.5 py-2">
      <p className="flex items-center gap-1 text-[10px] tracking-wide text-slate-500 uppercase">
        <Icon className="size-3" aria-hidden /> {label}
      </p>
      <p className="mt-0.5 truncate text-sm font-medium text-slate-200">{value}</p>
    </div>
  );
}
