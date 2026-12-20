import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Flag,
  ShieldAlert,
  Trophy,
  Users,
} from "lucide-react";
import { ConfirmActionForm } from "@/components/confirm-action-form";
import { Badge, type BadgeTone, statusTone } from "@/components/ui/form";
import { requireAdmin } from "@/lib/admin";
import { REPORT_REASONS } from "@/lib/community/reasons";
import { formatDateTime } from "@/lib/format";
import { takedownTestAction, updateReportStatusAction } from "@/lib/moderation/actions";
import { getLaunchMetrics, listModerationReports } from "@/lib/moderation/queries";

export const metadata: Metadata = {
  title: "Admin & moderation",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const funnelSteps = [
  { key: "signup_completed", label: "Signup completed" },
  { key: "import_started", label: "PDF import started" },
  { key: "import_ready", label: "PDF import ready (inline)" },
  { key: "import_queued", label: "PDF import queued (async)" },
  { key: "import_failed", label: "PDF import failed" },
  { key: "generation_started", label: "AI generation started" },
  { key: "generation_ready", label: "AI generation ready" },
  { key: "test_published", label: "Test published" },
  { key: "attempt_started", label: "Attempt started" },
  { key: "attempt_submitted", label: "Attempt submitted" },
  { key: "report_created", label: "Report submitted" },
];

const reportStatusTone: Record<string, BadgeTone> = {
  open: "amber",
  reviewing: "sky",
  resolved: "emerald",
  dismissed: "neutral",
};

function reasonLabel(reason: string): string {
  return REPORT_REASONS.find((item) => item.value === reason)?.label ?? reason;
}

function errorMessage(payload: Record<string, unknown>): string {
  const message = payload.message;
  return typeof message === "string" && message.length > 0 ? message : "No message captured.";
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ updated?: string; takedown?: string; error?: string }>;
}) {
  const [admin, query] = await Promise.all([requireAdmin(), searchParams]);
  const [reports, metrics] = await Promise.all([listModerationReports(100), getLaunchMetrics()]);
  const funnelMap = new Map(metrics.funnel.map((row) => [row.name, row.count]));
  const openReports = reports.filter(
    (report) => report.status === "open" || report.status === "reviewing",
  );

  return (
    <div className="space-y-8">
      <header className="glow-frame card-surface spotlight-card relative overflow-hidden rounded-2xl px-5 py-6 sm:px-6">
        <div
          className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-amber-400/10 blur-3xl"
          aria-hidden
        />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-200">
            <ShieldAlert className="size-3.5" aria-hidden />
            Phase 9 · Launch ops
          </span>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
            Admin &amp; moderation
          </h1>
          <p className="mt-2 max-w-2xl text-slate-400">
            Triage content reports, remove public tests when needed, and watch the launch funnel and
            recent server errors. Visible only to emails listed in <code>ADMIN_EMAILS</code>.
          </p>
          <p className="mt-3 text-xs text-slate-500">Signed in as {admin.email ?? "admin"}</p>
        </div>
      </header>

      {query.takedown === "1" ? (
        <p
          role="status"
          className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200"
        >
          Test removed from public discovery, pages and leaderboards. Open reports for this test
          were resolved.
        </p>
      ) : null}
      {query.updated ? (
        <p
          role="status"
          className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200"
        >
          Report status updated to <strong>{query.updated}</strong>.
        </p>
      ) : null}
      {query.error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-200"
        >
          That moderation action could not be completed. Refresh and try again.
        </p>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Launch metrics">
        <MetricCard
          icon={Users}
          label="Beta members"
          value={metrics.profiles}
          hint="Profiles created"
          tone="text-emerald-300"
        />
        <MetricCard
          icon={FileText}
          label="Public tests"
          value={metrics.publicTests}
          hint="Published and visible"
          tone="text-sky-300"
        />
        <MetricCard
          icon={Trophy}
          label="Graded attempts"
          value={metrics.gradedAttempts}
          hint="All-time submissions"
          tone="text-violet-300"
        />
        <MetricCard
          icon={Flag}
          label="Open reports"
          value={metrics.openReports}
          hint="Open or reviewing"
          tone="text-amber-300"
        />
      </section>

      <section className="card-surface rounded-2xl p-5" aria-labelledby="report-queue-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow-ruled text-amber-300">Trust &amp; safety</p>
            <h2 id="report-queue-heading" className="mt-2 text-lg font-semibold text-slate-100">
              Report queue
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {openReports.length} open or in review · {reports.length} recent report
              {reports.length === 1 ? "" : "s"} shown.
            </p>
          </div>
          <Link
            href="/content-policy"
            className="text-xs font-medium text-slate-400 transition hover:text-slate-200"
          >
            View public content policy →
          </Link>
        </div>

        {reports.length === 0 ? (
          <p className="mt-5 rounded-xl border border-white/8 bg-black/20 px-4 py-8 text-center text-sm text-slate-500">
            No reports have been submitted yet. When a user reports a public test it will appear
            here for triage.
          </p>
        ) : (
          <ul className="mt-5 space-y-3">
            {reports.map((report) => {
              const testRemoved = Boolean(report.testDeletedAt);
              const canClose = report.status === "open" || report.status === "reviewing";
              return (
                <li
                  key={report.id}
                  className="rounded-xl border border-white/8 bg-black/20 p-4"
                  data-testid={`report-row-${report.id}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={reportStatusTone[report.status] ?? "neutral"}>
                          {report.status}
                        </Badge>
                        <Badge tone="amber">{reasonLabel(report.reason)}</Badge>
                        <Badge tone={testRemoved ? "red" : statusTone(report.testStatus)}>
                          {testRemoved ? "removed" : report.testStatus}
                        </Badge>
                        <Badge tone="neutral">{report.testVisibility}</Badge>
                      </div>
                      <h3 className="mt-2 truncate text-sm font-semibold text-slate-100">
                        {testRemoved ? (
                          report.testTitle
                        ) : (
                          <Link
                            href={`/t/${report.testSlug}`}
                            className="inline-flex items-center gap-1.5 transition hover:text-emerald-200"
                            target="_blank"
                            rel="noreferrer"
                          >
                            {report.testTitle}
                            <ExternalLink className="size-3.5" aria-hidden />
                          </Link>
                        )}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Owner @{report.ownerUsername} · Reported by @{report.reporterUsername} ·{" "}
                        {formatDateTime(report.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {report.status === "open" ? (
                        <form action={updateReportStatusAction}>
                          <input type="hidden" name="reportId" value={report.id} />
                          <input type="hidden" name="status" value="reviewing" />
                          <button
                            type="submit"
                            className="h-8 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 text-xs font-semibold text-sky-200 transition hover:bg-sky-400/20"
                          >
                            Start review
                          </button>
                        </form>
                      ) : null}
                      {canClose ? (
                        <>
                          <form action={updateReportStatusAction}>
                            <input type="hidden" name="reportId" value={report.id} />
                            <input type="hidden" name="status" value="dismissed" />
                            <button
                              type="submit"
                              className="h-8 rounded-lg border border-white/15 px-3 text-xs font-semibold text-slate-300 transition hover:bg-white/5"
                            >
                              Dismiss
                            </button>
                          </form>
                          <form action={updateReportStatusAction}>
                            <input type="hidden" name="reportId" value={report.id} />
                            <input type="hidden" name="status" value="resolved" />
                            <button
                              type="submit"
                              className="h-8 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-400/20"
                            >
                              Resolve
                            </button>
                          </form>
                        </>
                      ) : null}
                      {!testRemoved ? (
                        <ConfirmActionForm
                          action={takedownTestAction}
                          message={`Remove "${report.testTitle}" from public discovery, pages and leaderboards and resolve its open reports?`}
                          hidden={{ reportId: report.id, testId: report.testId }}
                        >
                          <button
                            type="submit"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-400/30 bg-red-400/10 px-3 text-xs font-semibold text-red-200 transition hover:bg-red-400/20"
                          >
                            Takedown test
                          </button>
                        </ConfirmActionForm>
                      ) : null}
                    </div>
                  </div>
                  {report.details ? (
                    <p className="mt-3 rounded-lg border border-white/6 bg-white/[0.02] px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap text-slate-400">
                      {report.details}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="card-surface rounded-2xl p-5" aria-labelledby="funnel-heading">
          <div className="flex items-center gap-2">
            <Activity className="size-4.5 text-emerald-300" aria-hidden />
            <h2 id="funnel-heading" className="text-sm font-semibold text-slate-100">
              Launch funnel · last 7 days
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            First-party event counts stored in <code>telemetry_events</code>. No ad tracking and no
            document contents are recorded.
          </p>
          <dl className="mt-4 divide-y divide-white/6">
            {funnelSteps.map((step) => {
              const value = funnelMap.get(step.key) ?? 0;
              return (
                <div key={step.key} className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-sm text-slate-300">{step.label}</dt>
                  <dd
                    className={
                      value > 0
                        ? "font-mono text-sm font-semibold text-emerald-200"
                        : "font-mono text-sm text-slate-600"
                    }
                  >
                    {value}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>

        <div className="card-surface rounded-2xl p-5" aria-labelledby="errors-heading">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4.5 text-amber-300" aria-hidden />
            <h2 id="errors-heading" className="text-sm font-semibold text-slate-100">
              Recent server errors
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Last 25 captured failures from imports, publishing, AI generation, cron ticks and auth.
          </p>
          {metrics.recentErrors.length === 0 ? (
            <p className="mt-5 flex items-center gap-2 rounded-lg border border-emerald-400/15 bg-emerald-400/[0.04] px-3 py-4 text-xs text-emerald-200">
              <CheckCircle2 className="size-4" aria-hidden />
              No server errors captured yet. Nice and quiet.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {metrics.recentErrors.map((error) => (
                <li
                  key={error.id}
                  className="rounded-lg border border-white/8 bg-black/20 px-3 py-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-amber-200">
                      {error.name}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatDateTime(error.createdAt)}
                    </span>
                  </div>
                  {error.path ? (
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">{error.path}</p>
                  ) : null}
                  <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                    {errorMessage(error.payload)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  hint: string;
  tone: string;
}) {
  return (
    <div className="card-surface rounded-xl px-4 py-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs tracking-wide text-slate-500 uppercase">{label}</p>
        <Icon className={`size-4 ${tone}`} aria-hidden />
      </div>
      <p className="mt-1 text-2xl font-semibold text-slate-100">{value.toLocaleString("en-US")}</p>
      <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>
    </div>
  );
}
