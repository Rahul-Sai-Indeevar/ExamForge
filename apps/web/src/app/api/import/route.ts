import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb, parseJobs } from "@examforge/db";
import { getCurrentUser } from "@/lib/auth";
import { ImportError } from "@/lib/import/pipeline";
import { enqueueParseJob, processParseJob } from "@/lib/import/queue";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getTestById } from "@/lib/tests/queries";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 15 * 1024 * 1024;
const BUCKET = "question-papers";
const ACTIVE_JOB_STATUSES = new Set(["queued", "extracting", "structuring", "validating"]);

async function queuedResponse(jobId: string, stage?: string, progress?: number) {
  return NextResponse.json(
    {
      ok: true,
      queued: true,
      jobId,
      status: "queued",
      ...(stage ? { stage } : {}),
      ...(progress !== undefined ? { progress } : {}),
      message:
        "The import is processing in the background. Keep this tab open; Review Studio will open automatically when it is ready.",
    },
    { status: 202 },
  );
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "You need to log in to import a PDF." },
      { status: 401 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Upload a PDF file." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "No file was uploaded." }, { status: 400 });
  }

  if (file.size === 0) {
    return NextResponse.json({ ok: false, error: "The file is empty." }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { ok: false, error: "PDFs must be 15 MB or smaller." },
      { status: 413 },
    );
  }

  const buffer = await file.arrayBuffer();
  const signature = Buffer.from(buffer.slice(0, 5)).toString("latin1");
  if (signature !== "%PDF-") {
    return NextResponse.json(
      { ok: false, error: "That file is not a valid PDF." },
      { status: 400 },
    );
  }

  const hash = createHash("sha256").update(Buffer.from(buffer)).digest("hex");
  const db = getDb();

  // Reuse a previous successful import of the exact same file.
  const [existing] = await db
    .select({ testId: parseJobs.testId })
    .from(parseJobs)
    .where(
      and(
        eq(parseJobs.userId, user.id),
        eq(parseJobs.fileHash, hash),
        eq(parseJobs.status, "ready"),
        isNotNull(parseJobs.testId),
      ),
    )
    .orderBy(desc(parseJobs.createdAt))
    .limit(1);

  if (existing?.testId) {
    const test = await getTestById(existing.testId);
    if (test) {
      return NextResponse.json({
        ok: true,
        testId: existing.testId,
        deduped: true,
        questionCount: 0,
        message: "This exact PDF was already imported. Opening the existing draft.",
      });
    }
  }

  const filePath = `${user.id}/${hash}.pdf`;
  let jobId: string | null = null;

  try {
    const admin = createAdminSupabaseClient();
    const { error: uploadError } = await admin.storage.from(BUCKET).upload(filePath, buffer, {
      contentType: "application/pdf",
      upsert: true,
    });

    if (uploadError) {
      console.error("Storage upload failed:", uploadError.message);
      return NextResponse.json(
        { ok: false, error: "Could not store the PDF. Check storage configuration." },
        { status: 500 },
      );
    }

    jobId = await enqueueParseJob({
      userId: user.id,
      fileName: file.name,
      filePath,
      fileHash: hash,
    });

    const result = await processParseJob(jobId, { buffer, inline: true });
    if (!result) {
      throw new Error("The import job could not be claimed.");
    }

    if (result.deferred) {
      return queuedResponse(result.jobId, result.stage, result.progress);
    }

    return NextResponse.json({
      ok: true,
      jobId: result.jobId,
      testId: result.testId,
      questionCount: result.questionCount,
      pageCount: result.pageCount,
      provider: result.provider,
      warnings: result.warnings.slice(0, 12),
    });
  } catch (error) {
    const message =
      error instanceof ImportError
        ? error.message
        : "The import failed. The job may be retried automatically. Please try again or upload a different PDF.";

    console.error("PDF import failed:", error, jobId ? `(job ${jobId})` : "");

    if (jobId) {
      try {
        const [current] = await db
          .select({
            status: parseJobs.status,
            stage: parseJobs.stage,
            progress: parseJobs.progress,
          })
          .from(parseJobs)
          .where(and(eq(parseJobs.id, jobId), eq(parseJobs.userId, user.id)))
          .limit(1);

        if (current && ACTIVE_JOB_STATUSES.has(current.status)) {
          return queuedResponse(jobId, current.stage, current.progress);
        }
      } catch (statusError) {
        console.error("Could not check parse job status after import error:", statusError);
      }
    }

    const status = error instanceof ImportError ? error.status : 500;
    const code = error instanceof ImportError ? error.code : "import_failed";
    return NextResponse.json({ ok: false, error: message, code, jobId }, { status });
  }
}
