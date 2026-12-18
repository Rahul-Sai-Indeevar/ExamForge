import "server-only";

import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { getDb, parseJobs } from "@examforge/db";
import { uploadQuestionAsset } from "@/lib/assets";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createTestFromParsedDocument } from "@/lib/tests/mutations";
import { resolveInlineBudgetMs } from "./handoff";
import {
  ingestPdf,
  ImportError,
  IngestDeferredError,
  type IngestDeferredReason,
  type IngestProgressSnapshot,
  type IngestedPdf,
} from "./pipeline";
import { isRetryableParseFailure, retryDelaySeconds } from "./queue-policy";

const PAPER_BUCKET = "question-papers";
const DEFAULT_STALE_LOCK_MS = 2 * 60 * 1000;
const ACTIVE_STATUSES = ["extracting", "structuring", "validating"] as const;
const TIMING_KEYS = [
  "downloadMs",
  "extractionMs",
  "ocrMs",
  "structuringMs",
  "verificationMs",
  "assetsMs",
  "draftMs",
  "totalMs",
] as const;

const PROGRESS_LABELS: Record<IngestProgressSnapshot["stage"], string> = {
  extracted: "Text, layout and images extracted",
  ocr: "Running OCR on scanned pages",
  structuring: "Structuring questions with Gemini",
  verifying: "Second-model verification",
  storing_assets: "Storing figure assets",
};

const PROGRESS_VALUES: Record<IngestProgressSnapshot["stage"], number> = {
  extracted: 30,
  ocr: 35,
  structuring: 45,
  verifying: 65,
  storing_assets: 78,
};

export interface EnqueueParseJobInput {
  userId: string;
  fileName: string;
  filePath: string;
  fileHash: string;
}

export interface ParseJobResult {
  jobId: string;
  deferred?: false;
  testId: string;
  questionCount: number;
  pageCount: number;
  provider: "gemini" | "heuristic";
  warnings: string[];
  timingsMs: Record<string, number>;
}

export interface DeferredParseJobResult {
  jobId: string;
  deferred: true;
  reason: IngestDeferredReason;
  status: "queued";
  stage: string;
  progress: number;
  timingsMs: Record<string, number>;
}

export type ProcessParseJobResult = ParseJobResult | DeferredParseJobResult;

export interface TickResult {
  jobId: string;
  ok: boolean;
  deferred?: boolean;
  testId?: string;
  questionCount?: number;
  error?: string;
}

export interface ProcessParseJobOptions {
  buffer?: ArrayBuffer;
  workerId?: string;
  /** Run as the upload request's fast inline path, handing slow work to the queue. */
  inline?: boolean;
  inlineBudgetMs?: number;
}

export async function enqueueParseJob(input: EnqueueParseJobInput): Promise<string> {
  const db = getDb();
  const [job] = await db
    .insert(parseJobs)
    .values({
      userId: input.userId,
      fileName: input.fileName.slice(0, 255),
      filePath: input.filePath,
      fileHash: input.fileHash,
      status: "queued",
      stage: "Queued",
      progress: 5,
      nextAttemptAt: new Date(),
    })
    .returning({ id: parseJobs.id });

  if (!job) throw new Error("Could not enqueue the import job.");
  return job.id;
}

async function downloadPaper(filePath: string): Promise<ArrayBuffer> {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin.storage.from(PAPER_BUCKET).download(filePath);
  if (error || !data) {
    throw new Error(`Could not download the stored PDF: ${error?.message ?? "empty file"}`);
  }
  return data.arrayBuffer();
}

function resolveStaleLockMs(): number {
  const raw = Number(process.env.PARSE_JOB_STALE_LOCK_MS);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_STALE_LOCK_MS;
  return Math.max(60_000, Math.min(30 * 60_000, Math.round(raw)));
}

function emptyTimings(): Record<string, number> {
  return Object.fromEntries(TIMING_KEYS.map((key) => [key, 0]));
}

function applyTimings(target: Record<string, number>, source: Record<string, number>): void {
  for (const key of TIMING_KEYS) {
    const value = source[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      target[key] = Math.max(0, Math.round(value));
    }
  }
}

function stateFromSnapshot(snapshot: IngestProgressSnapshot): Record<string, unknown> {
  return {
    mode: snapshot.mode,
    scannedPages: snapshot.scannedPages,
    twoColumnPages: snapshot.twoColumnPages,
    tableCount: snapshot.tableCount,
    ...(snapshot.ocrProvider ? { ocrProvider: snapshot.ocrProvider } : {}),
  };
}

function resultMetrics(result: IngestedPdf): Record<string, unknown> {
  const meta = result.document.meta;
  return {
    mode: meta?.mode ?? result.extraction.mode,
    provider: result.provider,
    scannedPages: result.extraction.scannedPages.length,
    twoColumnPages: meta?.twoColumnPages ?? 0,
    tableCount: meta?.tableCount ?? 0,
    assetCount: meta?.assetCount ?? 0,
    visualPageCount: meta?.visualPageCount ?? 0,
    verificationDiscrepancies: meta?.verification?.discrepancies ?? 0,
    structureModel: meta?.structureModel ?? null,
    verifierModel: meta?.verifierModel ?? null,
    ocrProvider: meta?.ocrProvider ?? null,
  };
}

interface BuildMetricsInput {
  result?: IngestedPdf;
  state: Record<string, unknown>;
  timingsMs: Record<string, number>;
  queueWaitMs: number;
  inlineBudgetMs?: number;
  handoffReason?: string;
}

function buildMetrics(input: BuildMetricsInput): Record<string, unknown> {
  const base = input.result
    ? resultMetrics(input.result)
    : {
        mode: "typed",
        scannedPages: 0,
        twoColumnPages: 0,
        tableCount: 0,
        assetCount: 0,
        visualPageCount: 0,
        verificationDiscrepancies: 0,
        structureModel: null,
        verifierModel: null,
        ocrProvider: null,
        ...input.state,
      };
  const timingsMs: Record<string, number> = {};
  for (const key of TIMING_KEYS) {
    timingsMs[key] = Math.max(0, Math.round(input.timingsMs[key] ?? 0));
  }

  return {
    ...base,
    ...(input.handoffReason ? { handoffReason: input.handoffReason } : {}),
    queueWaitMs: Math.max(0, Math.round(input.queueWaitMs)),
    ...(input.inlineBudgetMs !== undefined
      ? { inlineBudgetMs: Math.max(0, Math.round(input.inlineBudgetMs)) }
      : {}),
    timingsMs,
  };
}

async function markJobError(
  job: { id: string; attempts: number; maxAttempts: number },
  error: unknown,
  metrics?: Record<string, unknown>,
): Promise<{ retryable: boolean; message: string }> {
  const db = getDb();
  const message =
    error instanceof ImportError
      ? error.message
      : error instanceof Error
        ? error.message
        : "The import failed.";
  const retryable = isRetryableParseFailure({
    code: error instanceof ImportError ? error.code : undefined,
    attempts: job.attempts,
    maxAttempts: job.maxAttempts,
  });
  const now = new Date();

  await db
    .update(parseJobs)
    .set({
      status: retryable ? "queued" : "failed",
      stage: retryable ? "Queued for retry" : "Failed",
      error: message.slice(0, 1500),
      ...(metrics ? { metrics } : {}),
      lockedAt: null,
      lockedBy: null,
      nextAttemptAt: retryable
        ? new Date(now.getTime() + retryDelaySeconds(job.attempts) * 1000)
        : null,
      updatedAt: now,
    })
    .where(eq(parseJobs.id, job.id));

  return { retryable, message };
}

/**
 * Atomically claim a parse job and run the full ingestion pipeline. The upload
 * request uses the inline mode: fast typed imports finish synchronously, while
 * scanned/handwritten pages or work that exceeds the inline budget are handed
 * back to the durable queue for the cron worker.
 */
export async function processParseJob(
  jobId: string,
  options: ProcessParseJobOptions = {},
): Promise<ProcessParseJobResult | null> {
  const processStartedAt = Date.now();
  const db = getDb();
  const isInline = options.inline === true;
  const inlineBudgetMs = isInline ? (options.inlineBudgetMs ?? resolveInlineBudgetMs()) : undefined;
  const deadlineAt = inlineBudgetMs !== undefined ? processStartedAt + inlineBudgetMs : undefined;
  const workerId = (
    options.workerId ?? `${isInline ? "inline" : "worker"}-${randomUUID().slice(0, 8)}`
  ).slice(0, 80);
  const staleBefore = new Date(Date.now() - resolveStaleLockMs());
  const now = new Date();

  const [job] = await db
    .update(parseJobs)
    .set({
      status: "extracting",
      stage: "Extracting text, layout and images",
      progress: 15,
      attempts: sql`${parseJobs.attempts} + 1`,
      lockedAt: now,
      lockedBy: workerId,
      nextAttemptAt: null,
      error: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(parseJobs.id, jobId),
        or(
          eq(parseJobs.status, "queued"),
          and(
            inArray(parseJobs.status, [...ACTIVE_STATUSES]),
            lte(parseJobs.lockedAt, staleBefore),
          ),
        ),
      ),
    )
    .returning();

  if (!job) return null;

  const existingMetrics = (job.metrics ?? {}) as Record<string, unknown>;
  const inheritedInlineBudgetMs =
    typeof existingMetrics.inlineBudgetMs === "number" ? existingMetrics.inlineBudgetMs : undefined;
  const inheritedHandoffReason =
    typeof existingMetrics.handoffReason === "string" ? existingMetrics.handoffReason : undefined;
  const effectiveInlineBudgetMs = inlineBudgetMs ?? inheritedInlineBudgetMs;
  const queueWaitMs = Math.max(0, now.getTime() - new Date(job.createdAt).getTime());
  const timingsMs = emptyTimings();
  let progressState: Record<string, unknown> = {};
  let pageCount: number | undefined = job.pageCount ?? undefined;
  let ingestionResult: IngestedPdf | undefined;

  const currentMetrics = (handoffReason: string | undefined = inheritedHandoffReason) =>
    buildMetrics({
      result: ingestionResult,
      state: progressState,
      timingsMs,
      queueWaitMs,
      inlineBudgetMs: effectiveInlineBudgetMs,
      handoffReason,
    });

  const reportProgress = async (snapshot: IngestProgressSnapshot) => {
    applyTimings(timingsMs, snapshot.timingsMs);
    progressState = { ...progressState, ...stateFromSnapshot(snapshot) };
    if (snapshot.pageCount > 0) pageCount = snapshot.pageCount;
    const status =
      snapshot.stage === "structuring"
        ? "structuring"
        : snapshot.stage === "verifying" || snapshot.stage === "storing_assets"
          ? "validating"
          : "extracting";
    try {
      await db
        .update(parseJobs)
        .set({
          status,
          stage: PROGRESS_LABELS[snapshot.stage],
          progress: PROGRESS_VALUES[snapshot.stage],
          ...(pageCount !== undefined ? { pageCount } : {}),
          metrics: currentMetrics(),
          updatedAt: new Date(),
        })
        .where(and(eq(parseJobs.id, job.id), eq(parseJobs.lockedBy, workerId)));
    } catch (error) {
      console.error("Could not persist parse job progress:", error);
    }
  };

  if (job.testId && job.extracted) {
    const restoredTimings = emptyTimings();
    if (existingMetrics.timingsMs && typeof existingMetrics.timingsMs === "object") {
      applyTimings(restoredTimings, existingMetrics.timingsMs as Record<string, number>);
    }
    const restoredMetrics = { ...existingMetrics, timingsMs: restoredTimings };
    const provider = existingMetrics.provider === "gemini" ? "gemini" : "heuristic";
    const warnings = Array.isArray(job.extracted.warnings) ? job.extracted.warnings : [];
    await db
      .update(parseJobs)
      .set({
        status: "ready",
        stage: "Ready for review",
        progress: 100,
        error: null,
        lockedAt: null,
        lockedBy: null,
        nextAttemptAt: null,
        metrics: restoredMetrics,
        updatedAt: new Date(),
      })
      .where(eq(parseJobs.id, job.id));

    return {
      jobId: job.id,
      testId: job.testId,
      questionCount: job.extracted.questions.length,
      pageCount: job.pageCount ?? 0,
      provider,
      warnings,
      timingsMs: { ...restoredTimings },
    };
  }

  try {
    const buffer =
      options.buffer ??
      (await (async () => {
        const downloadStartedAt = Date.now();
        try {
          return await downloadPaper(job.filePath);
        } finally {
          timingsMs.downloadMs = Math.round(Date.now() - downloadStartedAt);
        }
      })());

    const result = await ingestPdf(buffer, {
      storeAsset: (asset, data) => uploadQuestionAsset(job.userId, job.fileHash, asset, data),
      onProgress: reportProgress,
      deferVision: isInline,
      deadlineAt,
    });
    ingestionResult = result;
    applyTimings(timingsMs, result.timingsMs);
    pageCount = result.extraction.pageCount;

    await db
      .update(parseJobs)
      .set({
        status: "validating",
        stage: "Creating a review draft",
        progress: 85,
        pageCount: result.extraction.pageCount,
        metrics: currentMetrics(),
        updatedAt: new Date(),
      })
      .where(eq(parseJobs.id, job.id));

    const existingTestId = job.testId ?? null;
    let testId: string;
    if (existingTestId) {
      // A previous attempt created the draft but failed before marking the job
      // ready; reuse it instead of creating a duplicate on retry.
      testId = existingTestId;
    } else {
      const draftStartedAt = Date.now();
      try {
        ({ testId } = await createTestFromParsedDocument(job.userId, result.document, {
          fileName: job.fileName,
        }));
      } finally {
        timingsMs.draftMs = Math.round(Date.now() - draftStartedAt);
      }
      timingsMs.totalMs = Math.round(Date.now() - processStartedAt);
      try {
        await db
          .update(parseJobs)
          .set({
            testId,
            extracted: result.document,
            pageCount: result.extraction.pageCount,
            metrics: currentMetrics(),
            updatedAt: new Date(),
          })
          .where(eq(parseJobs.id, job.id));
      } catch (error) {
        console.error("Could not persist draft test id on parse job:", error);
      }
    }
    timingsMs.totalMs = Math.round(Date.now() - processStartedAt);

    await db
      .update(parseJobs)
      .set({
        status: "ready",
        stage: "Ready for review",
        progress: 100,
        pageCount: result.extraction.pageCount,
        extracted: result.document,
        metrics: currentMetrics(),
        testId,
        error: null,
        lockedAt: null,
        lockedBy: null,
        nextAttemptAt: null,
        updatedAt: new Date(),
      })
      .where(eq(parseJobs.id, job.id));

    return {
      jobId: job.id,
      testId,
      questionCount: result.document.questions.length,
      pageCount: result.extraction.pageCount,
      provider: result.provider,
      warnings: result.warnings,
      timingsMs: { ...timingsMs },
    };
  } catch (error) {
    if (error instanceof IngestDeferredError) {
      applyTimings(timingsMs, error.progress.timingsMs);
      progressState = { ...progressState, ...stateFromSnapshot(error.progress) };
      if (error.progress.pageCount > 0) pageCount = error.progress.pageCount;
      timingsMs.totalMs = Math.round(Date.now() - processStartedAt);

      const nowDeferred = new Date();
      const stage =
        error.reason === "vision"
          ? "Queued for OCR/vision worker"
          : "Queued for background processing";
      const progress = error.reason === "vision" ? 12 : 28;
      const deferredMetrics = buildMetrics({
        state: progressState,
        timingsMs,
        queueWaitMs,
        inlineBudgetMs: effectiveInlineBudgetMs,
        handoffReason: error.reason,
      });

      await db
        .update(parseJobs)
        .set({
          status: "queued",
          stage,
          progress,
          ...(pageCount !== undefined ? { pageCount } : {}),
          error: null,
          attempts: sql`GREATEST(${parseJobs.attempts} - 1, 0)`,
          lockedAt: null,
          lockedBy: null,
          nextAttemptAt: nowDeferred,
          metrics: deferredMetrics,
          updatedAt: nowDeferred,
        })
        .where(and(eq(parseJobs.id, job.id), eq(parseJobs.lockedBy, workerId)));

      return {
        jobId: job.id,
        deferred: true,
        reason: error.reason,
        status: "queued",
        stage,
        progress,
        timingsMs: { ...timingsMs },
      };
    }

    timingsMs.totalMs = Math.round(Date.now() - processStartedAt);
    const failureMetrics = {
      ...currentMetrics(),
      ...(error instanceof ImportError
        ? { errorCode: error.code }
        : { errorCode: "unexpected_error" }),
    };
    const { message } = await markJobError(
      { id: job.id, attempts: job.attempts, maxAttempts: job.maxAttempts },
      error,
      failureMetrics,
    );
    if (error instanceof ImportError) throw error;
    throw new Error(message);
  }
}

async function findNextJobId(): Promise<string | null> {
  const db = getDb();
  const staleBefore = new Date(Date.now() - resolveStaleLockMs());
  const now = new Date();
  const [candidate] = await db
    .select({ id: parseJobs.id })
    .from(parseJobs)
    .where(
      or(
        and(
          eq(parseJobs.status, "queued"),
          or(isNull(parseJobs.nextAttemptAt), lte(parseJobs.nextAttemptAt, now)),
        ),
        and(inArray(parseJobs.status, [...ACTIVE_STATUSES]), lte(parseJobs.lockedAt, staleBefore)),
      ),
    )
    .orderBy(parseJobs.createdAt)
    .limit(1);

  return candidate?.id ?? null;
}

/** Process up to `limit` due/retry/stale jobs. Safe to call from a cron worker. */
export async function tickParseQueue(limit = 1): Promise<TickResult[]> {
  const results: TickResult[] = [];
  const workerId = `worker-${randomUUID().slice(0, 8)}`;

  for (let processed = 0; processed < limit; processed += 1) {
    const jobId = await findNextJobId();
    if (!jobId) break;

    try {
      const result = await processParseJob(jobId, { workerId });
      if (!result) continue;
      if (result.deferred) {
        results.push({ jobId, ok: true, deferred: true });
        continue;
      }
      results.push({
        jobId,
        ok: true,
        testId: result.testId,
        questionCount: result.questionCount,
      });
    } catch (error) {
      results.push({
        jobId,
        ok: false,
        error: error instanceof Error ? error.message.slice(0, 500) : "Unknown import error",
      });
    }
  }

  return results;
}
