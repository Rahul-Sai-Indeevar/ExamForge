"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, FileText, Loader2, Upload, X } from "lucide-react";
import { cn } from "@examforge/ui";

interface ImportResponse {
  ok: boolean;
  testId?: string;
  jobId?: string;
  queued?: boolean;
  status?: string;
  stage?: string;
  progress?: number;
  questionCount?: number;
  provider?: "gemini" | "heuristic";
  deduped?: boolean;
  message?: string;
  error?: string;
  warnings?: string[];
}

interface JobStatusResponse {
  ok: boolean;
  jobId?: string;
  ready?: boolean;
  status?: string;
  stage?: string;
  progress?: number;
  error?: string | null;
  retrying?: boolean;
  testId?: string;
  message?: string;
}

interface TrackedJob {
  jobId: string;
  status: string;
  stage: string;
  progress: number;
  retrying: boolean;
  error: string | null;
}

const stages = [
  "Uploading the PDF…",
  "Extracting the text layer…",
  "Structuring questions with Gemini…",
  "Preparing the Review Studio…",
];

export function ImportForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(0);
  const [job, setJob] = useState<TrackedJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const jobId = job?.jobId ?? null;

  useEffect(() => {
    if (!busy || jobId) {
      if (!busy) setStage(0);
      return;
    }

    const timer = window.setInterval(() => {
      setStage((current) => Math.min(stages.length - 1, current + 1));
    }, 5000);

    return () => window.clearInterval(timer);
  }, [busy, jobId]);

  useEffect(() => {
    if (!jobId) return;

    let cancelled = false;
    let timer: number | undefined;
    let polls = 0;
    let failures = 0;

    const poll = async () => {
      polls += 1;
      try {
        const response = await fetch(`/api/import/${jobId}`, { cache: "no-store" });
        let data: JobStatusResponse;

        try {
          data = (await response.json()) as JobStatusResponse;
        } catch {
          throw new Error("The server returned an unexpected response while checking status.");
        }

        if (cancelled) return;

        if (!response.ok || !data.ok) {
          if (data.status === "failed" || response.status === 400 || response.status === 404) {
            setError(data.error ?? "The import failed. Try a different PDF.");
            setBusy(false);
            setJob(null);
            return;
          }
          throw new Error(data.error ?? "Could not check the import status.");
        }

        failures = 0;

        if (data.ready && data.testId) {
          router.push(`/dashboard/tests/${data.testId}/edit?imported=1`);
          router.refresh();
          return;
        }

        setJob((current) =>
          current
            ? {
                ...current,
                status: data.status ?? current.status,
                stage: data.stage ?? current.stage,
                progress: typeof data.progress === "number" ? data.progress : current.progress,
                retrying: Boolean(data.retrying),
                error: typeof data.error === "string" ? data.error : null,
              }
            : current,
        );

        timer = window.setTimeout(poll, polls < 20 ? 2500 : 5000);
      } catch (cause) {
        if (cancelled) return;
        failures += 1;
        if (failures >= 5) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Lost connection while checking the import. Check Recent imports and refresh.",
          );
          setBusy(false);
          setJob(null);
          return;
        }
        timer = window.setTimeout(poll, 2500 * failures);
      }
    };

    void poll();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [jobId, router]);

  function chooseFile(next: File | null) {
    setError(null);

    if (!next) {
      setFile(null);
      return;
    }

    if (next.type !== "application/pdf" && !next.name.toLowerCase().endsWith(".pdf")) {
      setError("Upload a PDF file.");
      return;
    }

    if (next.size > 15 * 1024 * 1024) {
      setError("PDFs must be 15 MB or smaller.");
      return;
    }

    setFile(next);
  }

  async function upload() {
    if (!file || busy) return;

    setBusy(true);
    setError(null);
    setJob(null);

    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch("/api/import", { method: "POST", body });
      let data: ImportResponse;

      try {
        data = (await response.json()) as ImportResponse;
      } catch {
        throw new Error("The server returned an unexpected response. Try again.");
      }

      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? "The import failed. Try a different PDF.");
      }

      if (data.testId) {
        router.push(`/dashboard/tests/${data.testId}/edit?imported=1`);
        router.refresh();
        return;
      }

      if (data.queued && data.jobId) {
        setJob({
          jobId: data.jobId,
          status: data.status ?? "queued",
          stage: data.stage ?? "Queued for background processing",
          progress: typeof data.progress === "number" ? data.progress : 10,
          retrying: false,
          error: null,
        });
        return;
      }

      throw new Error("The server did not return a draft or import job. Try again.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The import failed. Try again.");
      setBusy(false);
      setJob(null);
    }
  }

  const progress = job ? Math.max(4, Math.min(100, job.progress)) : null;
  const activeStage = job ? job.stage : stages[stage];

  return (
    <div className="glow-frame card-surface rounded-xl p-5">
      <div
        className={cn(
          "rounded-xl border border-dashed px-5 py-8 text-center transition",
          dragging ? "border-emerald-400/60 bg-emerald-400/5" : "border-white/15 bg-black/20",
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!busy) chooseFile(event.dataTransfer.files[0] ?? null);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          disabled={busy}
          onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
        />

        {file ? (
          <div className="flex items-center justify-center gap-3">
            <FileText className="size-8 text-emerald-300" />
            <div className="text-left">
              <p className="max-w-xs truncate text-sm font-medium text-slate-100">{file.name}</p>
              <p className="text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
            </div>
            {!busy ? (
              <button
                type="button"
                onClick={() => chooseFile(null)}
                className="rounded p-1 text-slate-500 transition hover:bg-white/5 hover:text-white"
                aria-label="Remove file"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <Upload className="mx-auto size-8 text-slate-500" />
            <p className="mt-3 text-sm text-slate-300">
              Drop a question-paper PDF here, or{" "}
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="font-medium text-emerald-300 hover:text-emerald-200"
              >
                browse files
              </button>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Typed, scanned or handwritten PDF · up to 15 MB
            </p>
          </>
        )}
      </div>

      {busy ? (
        <div className="mt-4">
          <div className="h-2 overflow-hidden rounded-full bg-white/5">
            {progress !== null ? (
              <div
                className="shimmer-bar h-full rounded-full transition-[width] duration-500"
                style={{ width: `${progress}%` }}
              />
            ) : (
              <div className="h-full w-1/3 animate-pulse rounded-full bg-emerald-400" />
            )}
          </div>
          <p className="mt-2 flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="size-3.5 animate-spin text-emerald-300" /> {activeStage}
          </p>
          {job?.retrying && job.error ? (
            <p className="mt-1 text-[11px] text-amber-200/75">
              Temporary error; retrying automatically: {job.error}
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-slate-500">
              {job
                ? `${Math.round(progress ?? 0)}% · Scanned, handwritten or slow imports continue in the background. Keep this tab open to open Review Studio automatically.`
                : "This usually takes 10–40 seconds. Keep this tab open."}
            </p>
          )}
        </div>
      ) : null}

      {error ? (
        <div className="mt-4 rounded-lg border border-red-400/25 bg-red-400/10 px-3 py-2 text-sm text-red-200">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
          </span>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-md text-[11px] leading-relaxed text-slate-500">
          Fast text-layer PDFs open immediately. Scanned, handwritten or slower imports are handed
          to the background worker and open automatically when ready. Nothing is published until you
          confirm in Review Studio.
        </p>
        <button
          type="button"
          onClick={upload}
          disabled={!file || busy}
          data-testid="upload-pdf"
          className="btn-glow btn-sheen inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300 disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {busy ? (job ? "Processing…" : "Importing…") : "Import PDF"}
        </button>
      </div>
    </div>
  );
}
