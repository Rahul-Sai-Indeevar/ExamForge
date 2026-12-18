/**
 * Async import handoff verification.
 *
 *   node --env-file=.env scripts/verify-async-import.mjs
 *
 * Requires the dev server on NEXT_PUBLIC_APP_URL (default http://localhost:3000)
 * and `npm run golden:generate` so eval/golden-corpus/scanned-01.pdf exists.
 *
 * 1. Creates a temporary user and signs in through the real UI.
 * 2. Uploads the scanned fixture and asserts the upload returns HTTP 202 with a
 *    queued job instead of blocking the request on vision processing.
 * 3. Checks persisted queue state, attempt accounting, handoff reason and timings.
 * 4. Triggers the authenticated worker tick (or local dev tick) to process the job.
 * 5. Waits for the import UI to poll job status and open Review Studio automatically.
 * 6. Checks the extracted title/questions and final stage timings in the database.
 * 7. Removes the storage objects, temporary user and cascaded rows.
 *
 * Optional env overrides: ASYNC_FIXTURE, ASYNC_HANDOFF_REASON,
 * ASYNC_TITLE_SUBSTRING, ASYNC_METADATA_MODE. Set CRON_SECRET or JOB_WORKER_SECRET
 * when the deployment requires auth for /api/jobs/tick.
 */

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";

const databaseUrl = process.env.DATABASE_URL;
const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
if (!databaseUrl || !projectUrl || !secretKey) process.exit(2);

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
const email = `async-probe-${Date.now()}@examforge.test`;
const username = `asyncprobe${Date.now().toString().slice(-8)}`;
const password = "AsyncProbePass123!";
let userId = null;
let browser = null;
let failed = false;
const check = (label, condition, detail = "") => {
  console.log(`  ${condition ? "ok  " : "FAIL"}  ${label}${detail ? ` · ${detail}` : ""}`);
  if (!condition) failed = true;
};

try {
  const created = await fetch(`${projectUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { username, display_name: "Async Probe" },
    }),
  });
  const body = await created.json();
  if (!created.ok || !body.id) throw new Error(`Could not create probe: ${JSON.stringify(body)}`);
  userId = body.id;
  check("Temporary user created", true, userId.slice(0, 8));

  const fixture = process.env.ASYNC_FIXTURE ?? "scanned-01.pdf";
  const expectedReason = process.env.ASYNC_HANDOFF_REASON ?? "vision";
  const expectedTitle = process.env.ASYNC_TITLE_SUBSTRING ?? "scanned science";
  const expectedMode = process.env.ASYNC_METADATA_MODE ?? "scanned";
  const scanned = await readFile(resolve("eval/golden-corpus", fixture));
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(30_000);
  await page.goto(`${appUrl}/login`, { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/dashboard");
  await page.goto(`${appUrl}/dashboard/import`, { waitUntil: "networkidle" });
  await page.locator('input[type="file"]').setInputFiles({
    name: fixture,
    mimeType: "application/pdf",
    buffer: scanned,
  });

  const responsePromise = page.waitForResponse(
    (response) => response.url().endsWith("/api/import") && response.request().method() === "POST",
    { timeout: 60_000 },
  );
  await page.getByTestId("upload-pdf").click();
  const importResponse = await responsePromise;
  const importBody = await importResponse.json();
  check(
    "Upload returns async handoff",
    importResponse.status() === 202 && importBody.queued === true,
    `status=${importResponse.status()} stage=${importBody.stage ?? "?"}`,
  );
  check(
    "Async response includes job id",
    typeof importBody.jobId === "string" && importBody.jobId.length > 0,
    importBody.jobId ?? "",
  );
  const jobId = importBody.jobId;
  await page
    .getByText(importBody.stage ?? "Queued", { exact: false })
    .first()
    .waitFor();

  const [queued] = await sql`
    select status, stage, progress, attempts, page_count, metrics
    from public.parse_jobs where id = ${jobId}
  `;
  check(
    "Job queued for background worker",
    queued?.status === "queued",
    `${queued?.status} / ${queued?.stage}`,
  );
  check("Handoff attempt not counted as failure", queued?.attempts === 0, String(queued?.attempts));
  check(
    "Handoff reason persisted",
    queued?.metrics?.handoffReason === expectedReason,
    String(queued?.metrics?.handoffReason),
  );
  check(
    "Extraction timing recorded before handoff",
    typeof queued?.metrics?.timingsMs?.extractionMs === "number",
    JSON.stringify(queued?.metrics?.timingsMs),
  );

  const navPromise = page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\/edit\?imported=1/, {
    timeout: 360_000,
  });
  const headers = { "content-type": "application/json" };
  const secret = process.env.CRON_SECRET ?? process.env.JOB_WORKER_SECRET;
  if (secret) headers.authorization = `Bearer ${secret}`;

  let tickProcessed = false;
  let tickDetail = "worker tick not attempted";
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const tickResponse = await fetch(`${appUrl}/api/jobs/tick?limit=1`, {
        method: "POST",
        headers,
        signal: AbortSignal.timeout(120_000),
      });
      const tickBody = await tickResponse.json().catch(() => null);
      const item = tickBody?.processed?.[0];
      if (tickResponse.ok && tickBody?.ok && item?.ok === true && item?.deferred !== true) {
        tickProcessed = true;
        tickDetail = JSON.stringify(tickBody).slice(0, 240);
        break;
      }
      tickDetail = `attempt ${attempt}: HTTP ${tickResponse.status} ${JSON.stringify(tickBody).slice(0, 200)}`;
    } catch (error) {
      tickDetail = `attempt ${attempt}: ${error instanceof Error ? error.message : String(error)}`;
    }

    const [state] = await sql`
      select status, attempts, max_attempts, next_attempt_at
      from public.parse_jobs where id = ${jobId}
    `;
    if (!state || state.status === "failed" || state.status === "ready") {
      tickDetail = `${tickDetail} · job ${state?.status ?? "missing"}`;
      break;
    }
    if (attempt === 4) break;

    const nextAttemptMs = state.next_attempt_at
      ? new Date(state.next_attempt_at).getTime()
      : Date.now() + 15_000;
    const waitMs = Math.max(1_500, Math.min(70_000, nextAttemptMs - Date.now() + 1_000));
    console.log(
      `  .. transient/tick retry (${tickDetail}); job ${state.status} will be retried in ${Math.ceil(waitMs / 1000)}s`,
    );
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  check("Worker tick processed job", tickProcessed, tickDetail);
  await navPromise;
  check("Review Studio opened after polling", true, page.url());

  const title = await page.getByTestId("test-title").inputValue();
  check("Title extracted", title.toLowerCase().includes(expectedTitle.toLowerCase()), title);
  const cards = await page.locator('[data-testid^="question-"]').count();
  check("Questions rendered", cards >= 3, `${cards} cards`);

  const [ready] = await sql`
    select status, stage, progress, attempts, page_count, test_id, metrics, extracted
    from public.parse_jobs where id = ${jobId}
  `;
  const timings = ready?.metrics?.timingsMs ?? {};
  check(
    "Background job ready",
    ready?.status === "ready" && Boolean(ready?.test_id),
    `${ready?.status} / ${ready?.stage}`,
  );
  check(
    "Provider recorded",
    ready?.metrics?.provider === "gemini",
    String(ready?.metrics?.provider),
  );
  check(
    "Handoff reason preserved",
    ready?.metrics?.handoffReason === expectedReason,
    String(ready?.metrics?.handoffReason),
  );
  if (expectedReason === "vision") {
    check(
      "Verification pass ran",
      typeof timings.verificationMs === "number" && timings.verificationMs > 0,
      JSON.stringify(timings),
    );
  }
  check(
    "Structuring timing recorded",
    typeof timings.structuringMs === "number" && timings.structuringMs > 0,
    JSON.stringify(timings),
  );
  check(
    "All timing stages recorded",
    [
      "downloadMs",
      "extractionMs",
      "ocrMs",
      "structuringMs",
      "verificationMs",
      "assetsMs",
      "draftMs",
      "totalMs",
    ].every((k) => typeof timings[k] === "number"),
    JSON.stringify(timings),
  );
  check(
    "Metadata mode stored",
    ready?.extracted?.meta?.mode === expectedMode,
    String(ready?.extracted?.meta?.mode),
  );
} catch (error) {
  failed = true;
  console.error(`Unexpected error: ${error.stack ?? error.message}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (userId) {
    const { data: files } = await storage.storage
      .from("question-papers")
      .list(userId)
      .catch(() => ({ data: null }));
    if (files?.length) {
      await storage.storage
        .from("question-papers")
        .remove(files.map((f) => `${userId}/${f.name}`))
        .catch(() => {});
    }
    await fetch(`${projectUrl}/auth/v1/admin/users/${userId}`, {
      method: "DELETE",
      headers: adminHeaders,
    }).catch(() => {});
  }
  await sql.end({ timeout: 5 }).catch(() => {});
}
console.log(failed ? "Async import verification failed" : "All async import checks passed");
process.exit(failed ? 1 : 0);
