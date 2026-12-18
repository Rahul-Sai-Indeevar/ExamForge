import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, FileText, Pencil, Upload, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/form";
import { ImportForm } from "@/components/import/import-form";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { listRecentParseJobs } from "@/lib/tests/queries";

export const metadata: Metadata = {
  title: "Import a PDF",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

function jobTone(status: string) {
  if (status === "ready") return "emerald" as const;
  if (status === "failed") return "red" as const;
  return "sky" as const;
}

export default async function ImportPage() {
  const user = await requireUser();
  const jobs = await listRecentParseJobs(user.id);
  const ready = jobs.filter((job) => job.status === "ready" && job.testId);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/tests"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-slate-200"
        >
          <ArrowLeft className="size-3.5" /> My tests
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
          Import a question paper
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Upload a typed, scanned or handwritten PDF. ExamForge extracts the text and figures,
          structures the questions with Gemini when configured, and opens the Review Studio with a
          draft. Nothing is published until you confirm.
        </p>
        <p className="mt-2 max-w-2xl text-xs text-amber-200/75">
          Parsed text and page images are sent to Google&apos;s free Gemini tier, which may use
          inputs to improve its products. Upload only papers you have the right to share.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
        <ImportForm />

        <aside className="card-surface space-y-3 rounded-xl p-5 text-sm">
          <h2 className="text-sm font-semibold text-slate-100">What works today</h2>
          <ul className="space-y-2 text-xs text-slate-400">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
              Typed PDFs with a text layer, including two-column layouts, tables and embedded
              figures.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
              Scanned and handwritten pages read with Gemini vision, with optional
              OCRmyPDF/Tesseract.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
              Answer-key parsing, missing-answer checks, second-model verification and a
              low-confidence review gate before publishing.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
              Slow or scanned imports continue in the background queue and open Review Studio when
              ready.
            </li>
            <li className="flex gap-2 text-slate-500">
              <XCircle className="mt-0.5 size-3.5 shrink-0 text-amber-400" />
              Vector/scanned diagram page-region cropping is still a follow-up; embedded figures are
              extracted and shown in review.
            </li>
          </ul>

          <div className="border-t border-white/6 pt-3">
            <p className="text-xs text-slate-500">
              No PDF handy? Build the test by hand in the Review Studio.
            </p>
            <Link
              href="/dashboard/tests"
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200"
            >
              <Pencil className="size-3.5" /> Create a test manually
            </Link>
          </div>
        </aside>
      </div>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">Recent imports</h2>
          {ready.length > 0 ? (
            <span className="text-xs text-slate-500">{ready.length} ready for review</span>
          ) : null}
        </div>

        {jobs.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-white/10 px-5 py-8 text-center">
            <FileText className="mx-auto size-6 text-slate-600" />
            <p className="mt-2 text-sm text-slate-400">
              No imports yet. Your first PDF starts here.
            </p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {jobs.slice(0, 10).map((job) => (
              <li
                key={job.id}
                className="card-surface flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm text-slate-200">
                    <Upload className="size-3.5 shrink-0 text-slate-500" />
                    <span className="truncate">{job.fileName}</span>
                    <Badge tone={jobTone(job.status)}>{job.status}</Badge>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDateTime(job.createdAt)}
                    {job.pageCount ? ` · ${job.pageCount} pages` : ""}
                    {job.error
                      ? ` · ${job.error.slice(0, 120)}`
                      : job.status === "ready"
                        ? ""
                        : ` · ${job.stage} (${job.progress}%)`}
                  </p>
                </div>

                {job.testId ? (
                  <Link
                    href={`/dashboard/tests/${job.testId}/edit`}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 transition hover:border-white/30 hover:bg-white/5"
                  >
                    <Pencil className="size-3.5" /> Review
                  </Link>
                ) : (
                  <Link
                    href={`/dashboard/tests`}
                    className="text-xs text-slate-500 hover:text-slate-300"
                  >
                    View tests
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
