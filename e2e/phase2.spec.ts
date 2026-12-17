import { test, expect } from "@playwright/test";

const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const canRun = Boolean(projectUrl && secretKey);

test.describe("Phase 2: paper to score", () => {
  test.skip(!canRun, "Supabase service credentials are required for the authenticated E2E test.");

  test("create, publish, attempt, review, retake and compare a test", async ({ page }) => {
    test.setTimeout(300_000);

    const stamp = Date.now().toString().slice(-10);
    const email = `phase2-${stamp}@examforge.test`;
    const username = `phase2${stamp}`;
    const password = "Phase2Probe123!";
    const title = `E2E Physics ${stamp}`;
    const similarTitle = `Similar Physics ${stamp.slice(-4)}`;

    const adminHeaders = {
      apikey: secretKey!,
      Authorization: `Bearer ${secretKey!}`,
      "content-type": "application/json",
    };

    const created = await fetch(`${projectUrl}/auth/v1/admin/users`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { username, display_name: "Phase 2 Probe" },
      }),
    });

    const body = (await created.json()) as { id?: string; msg?: string };
    if (!created.ok || !body.id) {
      throw new Error(`Could not create E2E user: ${JSON.stringify(body).slice(0, 200)}`);
    }
    const userId = body.id;
    let reporterId: string | undefined;

    try {
      const reporterEmail = `phase5-reporter-${stamp}@examforge.test`;
      const reporterCreated = await fetch(`${projectUrl}/auth/v1/admin/users`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          email: reporterEmail,
          password,
          email_confirm: true,
          user_metadata: { username: `reporter${stamp}`, display_name: "Phase 5 Reporter" },
        }),
      });
      const reporterBody = (await reporterCreated.json()) as { id?: string };
      if (!reporterCreated.ok || !reporterBody.id) {
        throw new Error("Could not create the E2E reporter user.");
      }
      reporterId = reporterBody.id;

      await page.goto("/login", { waitUntil: "networkidle" });
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await page.waitForURL("**/dashboard");

      await page.goto("/dashboard/tests", { waitUntil: "networkidle" });
      await page.getByTestId("new-test").click();
      await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\/edit/);

      await page.getByTestId("test-title").fill(title);
      await page.getByLabel("Exam type").fill("CBSE");
      await page.getByLabel("Subject").fill("Physics");
      await page.getByTestId("test-visibility").selectOption("public");
      await page.getByTestId("rights-attested").check();
      await page.getByTestId("question-prompt-0").fill("What is the SI unit of force?");
      const firstOptions = ["Joule", "Newton", "Watt", "Pascal"];
      for (let index = 0; index < firstOptions.length; index += 1) {
        await page.getByTestId(`option-0-${index}`).fill(firstOptions[index]!);
      }
      await page.getByTestId("correct-0-1").check();

      await page.getByRole("button", { name: /Add question to Section 1/ }).click();
      await page.getByTestId("question-prompt-1").fill("What is the SI unit of power?");
      const secondOptions = ["Joule", "Newton", "Watt", "Pascal"];
      for (let index = 0; index < secondOptions.length; index += 1) {
        await page.getByTestId(`option-1-${index}`).fill(secondOptions[index]!);
      }
      await page.getByTestId("correct-1-2").check();

      await page.getByLabel("Section 1 duration in minutes").fill("5");

      await page.getByTestId("save-draft").click();
      await expect(page.getByText(/Saved at/)).toBeVisible({ timeout: 15_000 });

      await page.getByTestId("publish-test").click();
      await page.getByTestId("confirm-publish").click();

      await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\?published=1/, {
        timeout: 30_000,
      });
      await expect(
        page.getByText("Published. Your test is live and ready for attempts."),
      ).toBeVisible();

      // A second public test gives the recommender a relevant candidate.
      await page.goto("/dashboard/tests", { waitUntil: "networkidle" });
      await page.getByTestId("new-test").click();
      await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\/edit/);
      await page.getByTestId("test-title").fill(similarTitle);
      await page.getByLabel("Exam type").fill("CBSE");
      await page.getByLabel("Subject").fill("Physics");
      await page.getByTestId("test-visibility").selectOption("public");
      await page.getByTestId("rights-attested").check();
      await page.getByTestId("question-prompt-0").fill("Which quantity is a vector?");
      const similarOptions = ["Speed", "Velocity", "Distance", "Time"];
      for (let index = 0; index < similarOptions.length; index += 1) {
        await page.getByTestId(`option-0-${index}`).fill(similarOptions[index]!);
      }
      await page.getByTestId("correct-0-1").check();
      await page.getByTestId("save-draft").click();
      await expect(page.getByText(/Saved at/)).toBeVisible({ timeout: 15_000 });
      await page.getByTestId("publish-test").click();
      await page.getByTestId("confirm-publish").click();
      await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\?published=1/, {
        timeout: 30_000,
      });

      await page.goto("/dashboard/tests", { waitUntil: "networkidle" });
      await page.getByRole("link", { name: title, exact: true }).click();
      await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+$/, { timeout: 15_000 });
      await page.getByTestId("start-attempt").click();
      await page.waitForURL(/\/attempts\/[0-9a-f-]+/, { timeout: 30_000 });

      await expect(page.getByTestId("runner-question")).toBeVisible();
      await expect(page.getByText(/left in section/)).toBeVisible();
      await expect(page.getByText("Section palette")).toBeVisible();

      // JEE-style review controls: mark question 1 and move to question 2.
      await page.getByTestId("answer-option-0-1").click();
      await page.getByTestId("mark-review-next").click();
      await expect(page.getByText("Question 2 of 2")).toBeVisible();
      await expect(page.getByTestId("palette-0")).toHaveAttribute("data-marked", "true");
      await expect(page.getByTestId("palette-0")).toHaveAttribute("data-answered", "true");

      // Clear response, verify last-question controls, then answer incorrectly.
      await page.getByTestId("answer-option-1-0").click();
      await expect(page.getByTestId("clear-response")).toBeEnabled();
      await page.getByTestId("clear-response").click();
      await expect(page.getByTestId("answer-option-1-0")).toHaveAttribute("aria-pressed", "false");
      await expect(page.getByTestId("save-next")).toBeDisabled();
      await expect(page.getByTestId("mark-review-next")).toBeDisabled();
      await page.getByTestId("answer-option-1-0").click();
      await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 15_000 });

      await page.reload({ waitUntil: "networkidle" });
      await expect(page.getByTestId("answer-option-0-1")).toHaveAttribute("aria-pressed", "true", {
        timeout: 15_000,
      });
      await expect(page.getByTestId("palette-0")).toHaveAttribute("data-marked", "true");
      await expect(page.getByTestId("palette-1")).toHaveAttribute("data-answered", "true");
      await expect(page.getByText(/left in section/)).toBeVisible();

      await page.waitForTimeout(1_000);
      await page.evaluate(() => {
        document.dispatchEvent(new Event("paste", { bubbles: true }));
      });
      await expect(page.getByTestId("integrity-signal-count")).toHaveText(/[1-9]\d*/, {
        timeout: 10_000,
      });

      // Delay the submit POST so the immediate lock overlay and frozen timer are observable.
      let delayedSubmit = false;
      await page.route("**/attempts/**", async (route) => {
        const request = route.request();
        const pathname = new URL(request.url()).pathname;
        if (
          !delayedSubmit &&
          request.method() === "POST" &&
          /\/attempts\/[0-9a-f-]+$/.test(pathname)
        ) {
          delayedSubmit = true;
          await new Promise((resolve) => setTimeout(resolve, 2_500));
        }
        await route.continue();
      });

      await page.getByTestId("submit-attempt").click();
      await page.getByTestId("confirm-submit").click();
      await expect(page.getByTestId("submit-lock-overlay")).toBeVisible();
      await expect(page.getByTestId("answer-option-0-1")).toBeDisabled();
      const timerText = await page.locator("header span.font-mono").textContent();
      await page.waitForTimeout(1_100);
      await expect(page.locator("header span.font-mono")).toHaveText(timerText ?? "");

      await page.waitForURL(/\/attempts\/[0-9a-f-]+\/results/, { timeout: 30_000 });
      await page.unroute("**/attempts/**");
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByText("50%").first()).toBeVisible();
      await expect(page.getByText("Correct", { exact: true }).first()).toBeVisible();
      await expect(page.getByText("Newton").first()).toBeVisible();
      await expect(page.getByText("Integrity signals")).toBeVisible();
      await expect(page.getByTestId("comparison-previous")).toContainText("first graded attempt");
      await expect(page.getByTestId("comparison-best")).toContainText("No earlier graded attempt");
      await expect(page.getByTestId("weak-topics")).toContainText("Weak topics");
      await expect(page.getByTestId("weak-topics")).toContainText("50%");
      await expect(page.getByTestId("attempt-advanced-analytics")).toBeVisible();
      await expect(page.getByTestId("section-performance")).toBeVisible();
      await expect(page.getByTestId("section-time-pie")).toBeVisible();
      await expect(page.getByTestId("section-strength-plot")).toBeVisible();
      await expect(page.getByTestId("difficulty-performance")).toBeVisible();
      await expect(page.getByTestId("difficulty-time-pie")).toBeVisible();
      await expect(page.getByTestId("similar-tests")).toContainText(similarTitle);

      // Retake and answer both correctly, submitting immediately so the last pending
      // debounced answer has to be flushed before grading.
      await page.getByRole("button", { name: "Retake" }).click();
      await page.waitForURL(/\/attempts\/[0-9a-f-]+$/, { timeout: 30_000 });
      await expect(page.getByTestId("runner-question")).toBeVisible();
      await page.getByTestId("answer-option-0-1").click();
      await page.getByTestId("save-next").click();
      await expect(page.getByTestId("answer-option-1-2")).toBeVisible({ timeout: 15_000 });
      await page.getByTestId("answer-option-1-2").click();
      await page.getByTestId("submit-attempt").click();
      await page.getByTestId("confirm-submit").click();

      await page.waitForURL(/\/attempts\/[0-9a-f-]+\/results/, { timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByText("100%").first()).toBeVisible();
      await expect(page.getByTestId("comparison-previous")).toContainText("Improved");
      await expect(page.getByTestId("previous-delta-score")).toContainText("+1 marks");
      await expect(page.getByTestId("previous-delta-accuracy")).toContainText("+50 pts");
      await expect(page.getByTestId("comparison-best")).toContainText("New best");
      await expect(page.getByTestId("topic-deltas")).toContainText("+50 pts");
      await expect(page.getByTestId("results-trend").locator("circle")).toHaveCount(2);
      await expect(page.getByTestId("weak-topics")).toContainText("No weak topics");
      await expect(page.getByTestId("section-performance")).toContainText("100%");
      await expect(page.getByTestId("difficulty-performance")).toContainText("100%");

      // The public library, share page and leaderboard use the same graded attempts.
      await page.goto(`/discover?q=${stamp}`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("public-test-card")).toHaveCount(1);
      await expect(page.getByTestId("public-test-card")).toContainText(title);
      await page.getByRole("link", { name: title, exact: true }).click();
      await page.waitForURL(/\/t\/[^/]+$/, { timeout: 15_000 });
      const testPath = new URL(page.url()).pathname;
      const ogImage = await page.request.get(
        `${new URL(page.url()).origin}${testPath}/opengraph-image`,
      );
      expect(ogImage.ok()).toBeTruthy();
      expect(ogImage.headers()["content-type"]).toContain("image/png");
      await expect(page.getByTestId("test-rating")).toContainText("owner cannot rate");
      await expect(page.getByTestId("similar-tests")).toContainText(similarTitle);
      await expect(page.getByTestId("test-leaderboard-teaser")).toContainText("Phase 2 Probe");
      await expect(page.getByTestId("test-leaderboard-teaser")).toContainText("100%");
      await page.getByRole("link", { name: /Full leaderboard/ }).click();
      await page.waitForURL(/\/t\/[^/]+\/leaderboard\?version=1$/, { timeout: 15_000 });
      await expect(page.getByTestId("leaderboard-version")).toContainText("Version 1");
      await expect(page.getByTestId("test-leaderboard")).toContainText("Phase 2 Probe");
      await expect(page.getByTestId("test-leaderboard")).toContainText("100%");

      await page.goto("/dashboard/attempts", { waitUntil: "networkidle" });
      await expect(page.getByRole("link", { name: title }).first()).toBeVisible();
      await page.locator('select[name="test"]').selectOption({ label: title });
      await page.locator('select[name="status"]').selectOption("graded");
      await page.locator('select[name="sort"]').selectOption("best");
      await page.getByTestId("apply-attempt-filters").click();
      await page.waitForURL(/status=graded/, { timeout: 15_000 });
      await expect(page.locator("article")).toHaveCount(2);
      await expect(page.locator("article").first()).toContainText("2 / 2");
      await expect(page.locator("article").nth(1)).toContainText("1 / 2");
      await expect(page.getByTestId("attempts-trend").locator("circle")).toHaveCount(2);

      await page.locator('select[name="status"]').selectOption("in_progress");
      await page.getByTestId("apply-attempt-filters").click();
      await page.waitForURL(/status=in_progress/, { timeout: 15_000 });
      await expect(page.getByText("No attempts match these filters")).toBeVisible();

      // Profile analytics aggregate both graded attempts and respect filters.
      await page.goto("/dashboard/analytics", { waitUntil: "networkidle" });
      await expect(page.getByTestId("profile-analytics")).toBeVisible();
      await expect(page.getByRole("heading", { name: "Your analytics" })).toBeVisible();
      await expect(page.getByTestId("profile-section-bars")).toBeVisible();
      await expect(page.getByTestId("profile-section-time-pie")).toBeVisible();
      await expect(page.getByTestId("profile-section-strength-plot")).toBeVisible();
      await expect(page.getByTestId("profile-difficulty-bars")).toBeVisible();
      await expect(page.getByTestId("profile-topic-bars")).toBeVisible();
      await expect(page.getByTestId("activity-heatmap-grid")).toBeVisible();
      await expect(page.getByTestId("topic-difficulty-heatmap-grid")).toBeVisible();
      await expect(page.getByTestId("profile-score-trend").locator("circle")).toHaveCount(2);

      await page.locator('select[name="test"]').selectOption({ index: 1 });
      await page.locator('select[name="range"]').selectOption("90");
      await page.getByTestId("apply-analytics-filters").click();
      await page.waitForURL(/range=90/, { timeout: 15_000 });
      await expect(page.getByTestId("analytics-scope")).toContainText(title);
      await expect(page.getByTestId("profile-difficulty-bars")).toBeVisible();

      // Publishing a new version creates a separate board; version 1 stays archived.
      await page.goto("/dashboard/tests", { waitUntil: "networkidle" });
      await page.getByRole("link", { name: title, exact: true }).click();
      await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+$/, { timeout: 15_000 });
      await page.getByRole("button", { name: "New version" }).click();
      await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\/edit/, { timeout: 15_000 });
      await page.getByTestId("save-draft").click();
      await expect(page.getByText(/Saved at/)).toBeVisible({ timeout: 15_000 });
      await page.getByTestId("publish-test").click();
      await page.getByTestId("confirm-publish").click();
      await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\?published=1/, {
        timeout: 30_000,
      });

      await page.goto(`${testPath}/leaderboard`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("leaderboard-version")).toContainText("Version 2");
      await expect(page.getByTestId("test-leaderboard")).toContainText("No scores yet");
      await page.locator('select[name="version"]').selectOption("1");
      await page.getByRole("button", { name: "View board" }).click();
      await page.waitForURL(/\/leaderboard\?version=1$/, { timeout: 15_000 });
      await expect(page.getByTestId("leaderboard-version")).toContainText("Version 1");
      await expect(page.getByTestId("test-leaderboard")).toContainText("Phase 2 Probe");
      await expect(page.getByTestId("test-leaderboard")).toContainText("100%");
      await expect(page.getByText(/viewing the archived board for version 1/i)).toBeVisible();

      // A signed-in non-owner can rate and report public content.
      await page.context().clearCookies();
      await page.goto("/login", { waitUntil: "networkidle" });
      await page.getByLabel("Email").fill(reporterEmail);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await page.waitForURL("**/dashboard");
      await page.goto(testPath, { waitUntil: "networkidle" });
      await expect(page.getByTestId("test-rating")).toContainText("No ratings yet");
      await page.getByTestId("rating-star-5").click();
      await page.getByTestId("save-rating").click();
      await expect(page.getByTestId("rating-saved")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId("test-rating")).toContainText("5.0/5");
      await expect(page.getByTestId("test-rating")).toContainText("1 rating");
      await page.locator("summary").filter({ hasText: "Report test" }).click();
      await page.getByLabel("Details").fill("Copyright review requested by the E2E test.");
      await page.getByRole("button", { name: "Submit report" }).click();
      await page.waitForURL(/reported=1/, { timeout: 15_000 });
      await expect(page.getByTestId("report-submitted")).toBeVisible({ timeout: 15_000 });

      // Deleting the owner's test closes the public page and every version board.
      await page.context().clearCookies();
      await page.goto("/login", { waitUntil: "networkidle" });
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await page.waitForURL("**/dashboard");
      await page.goto("/dashboard/tests", { waitUntil: "networkidle" });
      await page.getByRole("link", { name: title, exact: true }).click();
      await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+$/, { timeout: 15_000 });
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByRole("button", { name: "Delete test" }).click();
      await page.waitForURL("**/dashboard/tests", { timeout: 15_000 });

      await page.goto(testPath, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "404", level: 1 })).toBeVisible();
      await page.goto(`${testPath}/leaderboard?version=1`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "404", level: 1 })).toBeVisible();
    } finally {
      await fetch(`${projectUrl}/auth/v1/admin/users/${userId}`, {
        method: "DELETE",
        headers: adminHeaders,
      }).catch(() => {});
      if (reporterId) {
        await fetch(`${projectUrl}/auth/v1/admin/users/${reporterId}`, {
          method: "DELETE",
          headers: adminHeaders,
        }).catch(() => {});
      }
    }
  });
});
