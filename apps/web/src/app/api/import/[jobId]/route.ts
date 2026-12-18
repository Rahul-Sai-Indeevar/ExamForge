import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, parseJobs } from "@examforge/db";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const user = await getCurrentUser();
  if (!user) {
    return json({ ok: false, error: "You need to log in to check an import." }, 401);
  }

  const { jobId } = await context.params;
  if (!UUID_PATTERN.test(jobId)) {
    return json({ ok: false, error: "Invalid import job id." }, 400);
  }

  const db = getDb();
  const [job] = await db
    .select({
      id: parseJobs.id,
      status: parseJobs.status,
      stage: parseJobs.stage,
      progress: parseJobs.progress,
      error: parseJobs.error,
      attempts: parseJobs.attempts,
      maxAttempts: parseJobs.maxAttempts,
      testId: parseJobs.testId,
      extracted: parseJobs.extracted,
      metrics: parseJobs.metrics,
    })
    .from(parseJobs)
    .where(and(eq(parseJobs.id, jobId), eq(parseJobs.userId, user.id)))
    .limit(1);

  if (!job) {
    return json({ ok: false, jobId, error: "Import job not found." }, 404);
  }

  if (job.status === "failed") {
    return json({
      ok: false,
      jobId: job.id,
      status: job.status,
      stage: job.stage,
      progress: job.progress,
      error: job.error ?? "The import failed. Try a different PDF or create the test manually.",
    });
  }

  if (job.status === "ready" && job.testId) {
    const provider =
      job.metrics?.provider === "gemini" || job.metrics?.provider === "heuristic"
        ? job.metrics.provider
        : undefined;
    const warnings = Array.isArray(job.extracted?.warnings)
      ? job.extracted.warnings.slice(0, 12)
      : [];

    return json({
      ok: true,
      jobId: job.id,
      ready: true,
      status: "ready",
      stage: "Ready for review",
      progress: 100,
      testId: job.testId,
      questionCount: job.extracted?.questions?.length ?? 0,
      provider,
      warnings,
    });
  }

  const retrying = job.status === "queued" && job.attempts > 0;
  return json({
    ok: true,
    jobId: job.id,
    ready: false,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    attempts: job.attempts,
    maxAttempts: job.maxAttempts,
    retrying,
    error: retrying ? job.error : null,
  });
}
