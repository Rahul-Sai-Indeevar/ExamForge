import "server-only";

import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { getDb, parseJobs } from "@examforge/db";
import { uploadQuestionAsset } from "@/lib/assets";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createTestFromParsedDocument } from "@/lib/tests/mutations";
import { ingestPdf, ImportError, type IngestedPdf } from "./pipeline";
import { isRetryableParseFailure, retryDelaySeconds } from "./queue-policy";

const PAPER_BUCKET = "question-papers";
const STALE_LOCK_MS = 6 * 60 * 1000;
const ACTIVE_STATUSES = ["extracting", "structuring", "validating"] as const;

export interface EnqueueParseJobInput {
  userId: string;
  fileName: string;
  filePath: string;
  fileHash: string;
}

export interface ParseJobResult {
  jobId: string;
  testId: string;
  questionCount: number;
  pageCount: number;
  provider: "gemini" | "heuristic";
  warnings: string[];
}

export interface TickResult {
  jobId: string;
  ok: boolean;
  testId?: string;
  questionCount?: number;
  error?: string;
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

function metricsFor(result: IngestedPdf): Record<string, unknown> {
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

async function markJobError(
  job: { id: string; attempts: number; maxAttempts: number },
  error: unknown,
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
 * Atomically claim a parse job and run the full ingestion pipeline. A queued
 * job can be claimed by the upload request (fast inline path) or by the cron
 * worker (retries and stale locks after a serverless timeout).
 */
export async function processParseJob(
  jobId: string,
  options: { buffer?: ArrayBuffer; workerId?: string } = {},
): Promise<ParseJobResult | null> {
  const db = getDb();
  const workerId = (options.workerId ?? `inline-${randomUUID().slice(0, 8)}`).slice(0, 80);
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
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

  try {
    const buffer = options.buffer ?? (await downloadPaper(job.filePath));
    const result = await ingestPdf(buffer, {
      storeAsset: (asset, data) => uploadQuestionAsset(job.userId, job.fileHash, asset, data),
    });

    await db
      .update(parseJobs)
      .set({
        status: "validating",
        stage: "Creating a review draft",
        progress: 80,
        pageCount: result.extraction.pageCount,
        metrics: metricsFor(result),
        updatedAt: new Date(),
      })
      .where(eq(parseJobs.id, job.id));

    const { testId } = await createTestFromParsedDocument(job.userId, result.document, {
      fileName: job.fileName,
    });

    await db
      .update(parseJobs)
      .set({
        status: "ready",
        stage: "Ready for review",
        progress: 100,
        pageCount: result.extraction.pageCount,
        extracted: result.document,
        metrics: metricsFor(result),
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
    };
  } catch (error) {
    const { message } = await markJobError(
      { id: job.id, attempts: job.attempts, maxAttempts: job.maxAttempts },
      error,
    );
    if (error instanceof ImportError) throw error;
    throw new Error(message);
  }
}

async function findNextJobId(): Promise<string | null> {
  const db = getDb();
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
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
