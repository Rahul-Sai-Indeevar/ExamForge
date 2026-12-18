/**
 * AI test generation verification.
 *
 *   node --env-file=.env scripts/verify-generate.mjs
 *
 * Requires the dev server on NEXT_PUBLIC_APP_URL (default http://localhost:3000)
 * plus GEMINI_API_KEY and the Supabase admin/database credentials.
 *
 * 1. Creates a temporary user and signs in through the real UI.
 * 2. Generates a 5-question MCQ test from topics with a 15-minute duration.
 * 3. Asserts Review Studio opened automatically with the AI-generated notice,
 *    question count and provider/difficulty/duration metadata persisted.
 * 4. Makes the draft public, attests rights, publishes, and verifies the
 *    AI-generated label and disclosure on the test detail and public page.
 * 5. Exhausts the daily quota row and verifies the generation form locks out.
 * 6. Removes the temporary user, rate-limit row and cascaded test rows.
 */

import { chromium } from "playwright";
import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
if (!databaseUrl || !projectUrl || !secretKey || !process.env.GEMINI_API_KEY) {
  console.error(
    "Missing DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or GEMINI_API_KEY.",
  );
  process.exit(2);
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
const stamp = Date.now();
const email = `generate-probe-${stamp}@examforge.test`;
const username = `genprobe${String(stamp).slice(-8)}`;
const password = "GenerateProbe123!";
const topics = "Photosynthesis, light reactions, Calvin cycle";
let userId = null;
let browser = null;
let failed = false;

const check = (label, condition, detail = "") => {
  console.log(`  ${condition ? "ok  " : "FAIL"}  ${label}${detail ? ` · ${detail}` : ""}`);
  if (!condition) failed = true;
};

function configuredLimit() {
  const raw = process.env.GENERATION_DAILY_LIMIT;
  if (raw === undefined || raw.trim() === "") return 5;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 5;
  return Math.max(1, Math.min(100, Math.floor(parsed)));
}

try {
  const created = await fetch(`${projectUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { username, display_name: "Generate Probe" },
    }),
  });
  const createdBody = await created.json();
  if (!created.ok || !createdBody.id) {
    throw new Error(`Could not create probe user: ${JSON.stringify(createdBody)}`);
  }
  userId = createdBody.id;
  check("Temporary user created", true, userId.slice(0, 8));

  const day = new Date().toISOString().slice(0, 10);
  const quotaKey = `generate:daily:${userId}:${day}`;

  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  page.setDefaultTimeout(45_000);
  await page.goto(`${appUrl}/login`, { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/dashboard");

  await page.goto(`${appUrl}/dashboard/generate`, { waitUntil: "networkidle" });
  check(
    "Generation form opens with quota",
    (await page.getByTestId("generation-quota").innerText()).includes(
      `${configuredLimit()} of ${configuredLimit()}`,
    ),
  );
  check(
    "AI disclosure shown before generating",
    await page.getByTestId("ai-disclosure").isVisible(),
  );

  await page.getByTestId("generate-topics").fill(topics);
  await page.getByTestId("generate-subject").fill("Biology");
  await page.getByTestId("generate-exam").fill("NEET");
  await page.getByTestId("generate-difficulty").selectOption("medium");
  await page.getByTestId("generate-style").selectOption("mcq");
  await page.getByTestId("generate-count").fill("5");
  await page.getByTestId("generate-duration").fill("15");
  await page.getByTestId("generate-instructions").fill("Focus on the light-dependent reactions.");
  await page.getByTestId("generate-submit").click();

  const progressSeen = await page
    .getByTestId("generate-progress")
    .waitFor({ timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  check("Generating state shown while waiting", progressSeen);

  await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\/edit\?generated=1/, {
    timeout: 120_000,
  });
  const match = page.url().match(/\/dashboard\/tests\/([0-9a-f-]+)\/edit/);
  const testId = match?.[1];
  if (!testId) throw new Error(`Could not parse generated test id from ${page.url()}`);
  check("Review Studio opened after generation", true, testId.slice(0, 8));

  await page.getByTestId("ai-generated-notice").waitFor();
  check("AI-generated Review Studio notice visible", true);
  const title = await page.getByTestId("test-title").inputValue();
  check("Generated title populated", title.trim().length >= 3, title);
  const cardCount = await page
    .locator('[data-testid^="question-"]')
    .evaluateAll(
      (elements) =>
        elements.filter((element) =>
          /^question-\d+$/.test(element.getAttribute("data-testid") ?? ""),
        ).length,
    );
  check("Five generated question cards rendered", cardCount === 5, `${cardCount} cards`);
  check(
    "Generated questions need no confidence review",
    (await page.getByTestId("review-checklist").count()) === 0,
  );

  const [testRow] = await sql`
    select slug, status, visibility, ai_generated, ai_generation_meta, settings
    from public.tests where id = ${testId}
  `;
  const meta = testRow?.ai_generation_meta ?? {};
  check("Test marked AI-generated in database", testRow?.ai_generated === true);
  check("Draft waits in review status", testRow?.status === "review", String(testRow?.status));
  check("Generated test is private before publish", testRow?.visibility === "private");
  check(
    "Generation metadata persisted",
    meta.provider === "gemini" &&
      typeof meta.model === "string" &&
      meta.model.length > 0 &&
      meta.topics === topics &&
      meta.requestedDifficulty === "medium" &&
      meta.questionStyle === "mcq" &&
      meta.questionCount === 5 &&
      meta.durationMinutes === 15 &&
      typeof meta.generatedAt === "string",
    JSON.stringify(meta).slice(0, 220),
  );
  check(
    "Duration target saved in test settings",
    testRow?.settings?.durationMinutes === 15,
    String(testRow?.settings?.durationMinutes),
  );

  const questionRows = await sql`
    select type, prompt, correct_answer, explanation, marks, source_page
    from public.questions
    where version_id = (
      select id from public.test_versions where test_id = ${testId} order by version desc limit 1
    )
    order by order_index
  `;
  check(
    "Five single-choice questions stored",
    questionRows.length === 5 && questionRows.every((row) => row.type === "single_choice"),
    `${questionRows.length} rows`,
  );
  check(
    "Every question has answer key, explanation and one mark",
    questionRows.every(
      (row) =>
        typeof row.correct_answer === "string" &&
        row.correct_answer.length > 0 &&
        typeof row.explanation === "string" &&
        row.explanation.trim().length > 0 &&
        row.marks === 1 &&
        row.source_page === null,
    ),
  );

  const [quotaRow] = await sql`
    select count from public.rate_limits where key = ${quotaKey}
  `;
  check("Daily quota consumed once", quotaRow?.count === 1, String(quotaRow?.count));

  await page.goto(`${appUrl}/dashboard/generate`, { waitUntil: "networkidle" });
  check(
    "Form reflects one remaining use",
    (await page.getByTestId("generation-quota").innerText()).includes(
      `${configuredLimit() - 1} of ${configuredLimit()}`,
    ),
  );

  await page.goto(`${appUrl}/dashboard/tests/${testId}/edit`, { waitUntil: "networkidle" });
  await page.getByTestId("ai-generated-notice").waitFor();
  await page.getByTestId("test-visibility").selectOption("public");
  await page.getByTestId("rights-attested").check();
  await page.getByTestId("publish-test").click();
  await page.getByTestId("confirm-publish").click();
  await page.waitForURL(new RegExp(`/dashboard/tests/${testId}\\?published=1`), {
    timeout: 60_000,
  });
  check("Generated draft publishes through Review Studio", true);
  check(
    "AI-generated badge on test detail",
    (await page.getByText("AI-generated", { exact: false }).count()) > 0,
  );

  const [published] = await sql`
    select slug, title, status, visibility, ai_generated from public.tests where id = ${testId}
  `;
  check(
    "Publish keeps AI label and public visibility",
    published?.status === "published" &&
      published?.visibility === "public" &&
      published?.ai_generated === true,
  );

  await page.goto(`${appUrl}/t/${published.slug}`, { waitUntil: "networkidle" });
  check(
    "Public page shows AI-generated label",
    (await page.getByText("AI-generated", { exact: false }).count()) > 0,
  );
  check(
    "Public page shows AI-generated disclosure",
    await page.getByTestId("ai-generated-disclosure").isVisible(),
  );

  const searchQuery = String(published.title)
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join(" ");
  await page.goto(`${appUrl}/discover?q=${encodeURIComponent(searchQuery)}`, {
    waitUntil: "networkidle",
  });
  const discoverCard = page
    .locator('article[data-testid="public-test-card"]')
    .filter({ hasText: published.title })
    .first();
  check("Published AI test appears in discovery search", (await discoverCard.count()) === 1);
  check(
    "Discovery card shows AI-generated label",
    (await discoverCard.count()) === 1 &&
      (await discoverCard.innerText()).toLowerCase().includes("ai-generated"),
  );

  const limit = configuredLimit();
  await sql`update public.rate_limits set count = ${limit}, updated_at = now() where key = ${quotaKey}`;
  await page.goto(`${appUrl}/dashboard/generate`, { waitUntil: "networkidle" });
  await page.getByTestId("generation-exhausted").waitFor();
  check(
    "Exhausted quota shows reset notice",
    (await page.getByTestId("generation-exhausted").innerText()).includes("Resets") ||
      (await page.getByTestId("generation-exhausted").innerText()).includes("reset"),
  );
  check(
    "Generate button disabled at zero quota",
    await page.getByTestId("generate-submit").isDisabled(),
  );
} catch (error) {
  failed = true;
  console.error(`Unexpected error: ${error?.stack ?? error?.message ?? error}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (userId) {
    await sql`delete from public.rate_limits where key like ${`generate:daily:${userId}:%`}`.catch(
      () => {},
    );
    await fetch(`${projectUrl}/auth/v1/admin/users/${userId}`, {
      method: "DELETE",
      headers: adminHeaders,
    }).catch(() => {});
  }
  await sql.end({ timeout: 5 }).catch(() => {});
}
console.log(failed ? "AI generation verification failed" : "All AI generation checks passed");
process.exit(failed ? 1 : 0);
