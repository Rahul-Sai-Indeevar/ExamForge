/**
 * PDF import verification.
 *
 *   node --env-file=.env scripts/verify-import.mjs
 *
 * Requires the dev server on NEXT_PUBLIC_APP_URL (default http://localhost:3000).
 *
 * 1. Creates a temporary user and signs in through the real UI.
 * 2. Generates a typed MCQ PDF (answer key included) and imports it.
 * 3. Generates a fill-in-the-blank PDF with inline answers and imports it.
 * 4. Asserts both parse jobs are ready and the Review Studio opened with the
 *    extracted questions.
 * 5. Removes the storage objects, the temporary user and cascaded rows.
 */

import { chromium } from "playwright";
import { PDFDocument, StandardFonts } from "pdf-lib";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";

const databaseUrl = process.env.DATABASE_URL;
const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

if (!databaseUrl || !projectUrl || !secretKey) {
  console.error("Missing DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const adminHeaders = {
  apikey: secretKey,
  Authorization: `Bearer ${secretKey}`,
  "content-type": "application/json",
};

const sql = postgres(databaseUrl, {
  max: 1,
  connect_timeout: 20,
  ssl: "require",
  onnotice: () => {},
});

const storage = createClient(projectUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const email = `import-probe-${Date.now()}@examforge.test`;
const username = `importprobe${Date.now().toString().slice(-8)}`;
const password = "ImportProbePass123!";

let userId = null;
let browser = null;
let failed = false;

const check = (label, condition, detail = "") => {
  console.log(`  ${condition ? "ok  " : "FAIL"}  ${label}${detail ? ` · ${detail}` : ""}`);
  if (!condition) failed = true;
};

async function buildPdf(lines) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let page = doc.addPage([595, 842]);
  let y = 790;

  for (const line of lines) {
    if (y < 60) {
      page = doc.addPage([595, 842]);
      y = 790;
    }
    page.drawText(line, { x: 50, y, size: 12, font });
    y -= 22;
  }

  return Buffer.from(await doc.save());
}

async function buildFixturePdf() {
  return buildPdf([
    "Physics Sample Paper",
    "Time: 30 minutes",
    "",
    "1. What is the SI unit of force?",
    "(A) Joule",
    "(B) Newton",
    "(C) Watt",
    "(D) Pascal",
    "",
    "2. The acceleration due to gravity on Earth is approximately",
    "(A) 8.9 m/s2",
    "(B) 9.8 m/s2",
    "(C) 10.8 m/s2",
    "(D) 11.8 m/s2",
    "",
    "3. Light travels in a straight line.",
    "(A) True",
    "(B) False",
    "",
    "Answer Key",
    "1. B",
    "2. B",
    "3. A",
  ]);
}

async function buildShortAnswerPdf() {
  return buildPdf([
    "Biology Fill in the Blanks",
    "Time: 20 minutes",
    "",
    "1. The SI unit of force is ______.",
    "Answer: newton",
    "",
    "2. 2 + 2 = ______.",
    "Ans: 4",
    "",
    "3. Name the process plants use to make food.",
    "Answer: photosynthesis",
    "",
    "4. Water freezes at ______ degrees Celsius.",
    "Answer: 0",
  ]);
}

try {
  console.log("\nPDF import verification\n───────────────────────────────");

  const created = await fetch(`${projectUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { username, display_name: "Import Probe" },
    }),
  });

  const body = await created.json();
  if (!created.ok || !body.id) {
    throw new Error(`Could not create probe user: ${JSON.stringify(body).slice(0, 180)}`);
  }
  userId = body.id;
  check("Temporary user created", true, `id=${userId.slice(0, 8)}…`);

  const pdf = await buildFixturePdf();
  check("Typed PDF fixture generated", pdf.length > 1000, `${pdf.length} bytes`);

  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(30_000);

  await page.goto(`${appUrl}/login`, { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/dashboard");
  check("Signed in to the dashboard", true);

  await page.goto(`${appUrl}/dashboard/import`, { waitUntil: "networkidle" });
  await page.locator('input[type="file"]').setInputFiles({
    name: "physics-sample-paper.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  check("PDF attached to the import form", true);

  const startedAt = Date.now();
  await page.getByTestId("upload-pdf").click();
  await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\/edit\?imported=1/, {
    timeout: 120_000,
  });
  check("Import opened the Review Studio", true, `${Math.round((Date.now() - startedAt) / 1000)}s`);

  const titleValue = await page.getByTestId("test-title").inputValue();
  check("Test title extracted", titleValue.toLowerCase().includes("physics"), titleValue);

  const firstPrompt = await page.getByTestId("question-prompt-0").inputValue();
  check(
    "First question extracted",
    firstPrompt.toLowerCase().includes("unit of force"),
    firstPrompt,
  );

  const questionCards = await page.locator('[data-testid^="question-"]').count();
  check("At least three question cards rendered", questionCards >= 3, `${questionCards} cards`);

  const warningVisible = await page
    .getByText("Parser warnings")
    .isVisible()
    .catch(() => false);
  check("Parser review warnings shown", warningVisible);

  const [job] = await sql`
    select status, page_count, test_id, extracted, metrics
    from public.parse_jobs
    where user_id = ${userId}
    order by created_at desc
    limit 1
  `;

  check("Parse job finished", job?.status === "ready", job?.status ?? "missing");
  check("Parse job linked to a test", Boolean(job?.test_id), job?.test_id ?? "missing");

  const timings = job?.metrics?.timingsMs;
  const timingKeys = [
    "downloadMs",
    "extractionMs",
    "ocrMs",
    "structuringMs",
    "verificationMs",
    "assetsMs",
    "draftMs",
    "totalMs",
  ];
  check(
    "Stage timings recorded in job metrics",
    Boolean(timings) && timingKeys.every((key) => typeof timings?.[key] === "number"),
    timingKeys.map((key) => `${key}=${timings?.[key] ?? "missing"}`).join(", "),
  );

  const extractedQuestions = job?.extracted?.questions?.length ?? 0;
  check("Parsed questions persisted", extractedQuestions >= 3, `${extractedQuestions} questions`);

  const warnings = job?.extracted?.warnings ?? [];
  const geminiSucceeded = warnings.some((warning) =>
    String(warning).startsWith("Structured with Gemini"),
  );
  const heuristicFallback = warnings.some((warning) =>
    String(warning).startsWith("Gemini structuring failed"),
  );
  check(
    "Structuring completed (Gemini or heuristic fallback)",
    geminiSucceeded || heuristicFallback,
    geminiSucceeded
      ? "provider=gemini"
      : heuristicFallback
        ? "provider=heuristic (Gemini unavailable)"
        : String(warnings[0] ?? "no warnings").slice(0, 120),
  );

  const shortPdf = await buildShortAnswerPdf();
  check("Short-answer PDF fixture generated", shortPdf.length > 1000, `${shortPdf.length} bytes`);

  await page.goto(`${appUrl}/dashboard/import`, { waitUntil: "networkidle" });
  await page.locator('input[type="file"]').setInputFiles({
    name: "biology-fill-in-the-blanks.pdf",
    mimeType: "application/pdf",
    buffer: shortPdf,
  });
  const shortStartedAt = Date.now();
  await page.getByTestId("upload-pdf").click();
  await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\/edit\?imported=1/, {
    timeout: 120_000,
  });
  check(
    "Short-answer import opened the Review Studio",
    true,
    `${Math.round((Date.now() - shortStartedAt) / 1000)}s`,
  );

  const shortTitle = await page.getByTestId("test-title").inputValue();
  check("Short-answer title extracted", shortTitle.toLowerCase().includes("biology"), shortTitle);
  const shortPrompt = await page.getByTestId("question-prompt-0").inputValue();
  check(
    "First fill-in-the-blank question extracted",
    shortPrompt.toLowerCase().includes("si unit of force"),
    shortPrompt,
  );
  const shortCards = await page.locator('[data-testid^="question-"]').count();
  check("At least four short-answer cards rendered", shortCards >= 4, `${shortCards} cards`);

  const [shortJob] = await sql`
    select status, page_count, test_id, extracted
    from public.parse_jobs
    where user_id = ${userId}
    order by created_at desc
    limit 1
  `;
  check(
    "Short-answer parse job finished",
    shortJob?.status === "ready",
    shortJob?.status ?? "missing",
  );
  const shortQuestions = shortJob?.extracted?.questions ?? [];
  check(
    "Short-answer questions persisted",
    shortQuestions.length >= 4,
    `${shortQuestions.length} questions`,
  );
  check(
    "Short-answer types recognized",
    shortQuestions.some((question) => question.type === "short_answer") &&
      shortQuestions.some((question) => question.type === "numeric"),
    shortQuestions.map((question) => question.type).join(", "),
  );
  const shortWarnings = shortJob?.extracted?.warnings ?? [];
  check(
    "No unsupported-numbering rejection",
    !shortWarnings.some((warning) => String(warning).includes("No numbered questions")),
    String(shortWarnings[0] ?? "no warnings").slice(0, 120),
  );

  if (process.env.SCREENSHOT_PATH) {
    await page.screenshot({ path: process.env.SCREENSHOT_PATH, fullPage: true });
    check("Screenshot saved", true, process.env.SCREENSHOT_PATH);
  }
} catch (error) {
  failed = true;
  console.error(`\nUnexpected error: ${error.message}`);
} finally {
  if (browser) await browser.close().catch(() => {});

  if (userId) {
    const { data: files } = await storage.storage
      .from("question-papers")
      .list(userId)
      .catch(() => ({
        data: null,
      }));

    if (files && files.length > 0) {
      const paths = files.map((file) => `${userId}/${file.name}`);
      const { error } = await storage.storage.from("question-papers").remove(paths);
      check("Storage objects removed", !error, error?.message ?? `${paths.length} file(s)`);
    }

    const deleted = await fetch(`${projectUrl}/auth/v1/admin/users/${userId}`, {
      method: "DELETE",
      headers: adminHeaders,
    }).catch(() => null);
    check("Temporary user deleted", Boolean(deleted?.ok), deleted ? `HTTP ${deleted.status}` : "");

    const [after] = await sql`
      select count(*)::int as count from public.profiles where id = ${userId}
    `;
    check("Profile cascaded on delete", after.count === 0);

    const [testsAfter] = await sql`
      select count(*)::int as count from public.tests where owner_id = ${userId}
    `;
    check("Imported test cascaded on delete", testsAfter.count === 0);
  }

  await sql.end({ timeout: 5 }).catch(() => {});
}

console.log("───────────────────────────────");
console.log(failed ? "PDF import verification failed\n" : "All PDF import checks passed\n");
process.exit(failed ? 1 : 0);
