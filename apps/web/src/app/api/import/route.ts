import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb, parseJobs } from "@examforge/db";
import { getCurrentUser } from "@/lib/auth";
import { ingestPdf, ImportError } from "@/lib/import/pipeline";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createTestFromParsedDocument } from "@/lib/tests/mutations";
import { getTestById } from "@/lib/tests/queries";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 15 * 1024 * 1024;
const BUCKET = "question-papers";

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

    const [job] = await db
      .insert(parseJobs)
      .values({
        userId: user.id,
        fileName: file.name.slice(0, 255),
        filePath,
        fileHash: hash,
        status: "extracting",
        stage: "Extracting text layer",
        progress: 15,
      })
      .returning({ id: parseJobs.id });

    jobId = job?.id ?? null;

    if (jobId) {
      await db
        .update(parseJobs)
        .set({
          status: "structuring",
          stage: "Structuring questions with Gemini",
          progress: 45,
          updatedAt: new Date(),
        })
        .where(eq(parseJobs.id, jobId));
    }

    const result = await ingestPdf(buffer);

    if (jobId) {
      await db
        .update(parseJobs)
        .set({
          status: "validating",
          stage: "Creating a review draft",
          progress: 80,
          pageCount: result.extraction.pageCount,
          updatedAt: new Date(),
        })
        .where(eq(parseJobs.id, jobId));
    }

    const { testId } = await createTestFromParsedDocument(user.id, result.document, {
      fileName: file.name,
    });

    if (jobId) {
      await db
        .update(parseJobs)
        .set({
          status: "ready",
          stage: "Ready for review",
          progress: 100,
          pageCount: result.extraction.pageCount,
          extracted: result.document,
          testId,
          error: null,
          updatedAt: new Date(),
        })
        .where(eq(parseJobs.id, jobId));
    }

    return NextResponse.json({
      ok: true,
      testId,
      questionCount: result.document.questions.length,
      pageCount: result.extraction.pageCount,
      provider: result.provider,
      warnings: result.warnings.slice(0, 12),
    });
  } catch (error) {
    const message =
      error instanceof ImportError
        ? error.message
        : "The import failed. Please try again with a different PDF.";

    console.error("PDF import failed:", error);

    if (jobId) {
      await db
        .update(parseJobs)
        .set({
          status: "failed",
          stage: "Failed",
          error: message.slice(0, 1500),
          updatedAt: new Date(),
        })
        .where(eq(parseJobs.id, jobId));
    }

    const status = error instanceof ImportError ? error.status : 500;
    const code = error instanceof ImportError ? error.code : "import_failed";

    return NextResponse.json({ ok: false, error: message, code }, { status });
  }
}
