import { test, expect } from "@playwright/test";

const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const canRun = Boolean(projectUrl && secretKey);

test.describe("Phase 2: paper to score", () => {
  test.skip(!canRun, "Supabase service credentials are required for the authenticated E2E test.");

  test("create, publish, attempt and score a test", async ({ page }) => {
    test.setTimeout(120_000);

    const stamp = Date.now().toString().slice(-10);
    const email = `phase2-${stamp}@examforge.test`;
    const username = `phase2${stamp}`;
    const password = "Phase2Probe123!";
    const title = `E2E Physics ${stamp}`;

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

    try {
      await page.goto("/login", { waitUntil: "networkidle" });
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await page.waitForURL("**/dashboard");

      await page.goto("/dashboard/tests", { waitUntil: "networkidle" });
      await page.getByTestId("new-test").click();
      await page.waitForURL(/\/dashboard\/tests\/[0-9a-f-]+\/edit/);

      await page.getByTestId("test-title").fill(title);
      await page.getByTestId("question-prompt-0").fill("What is the SI unit of force?");

      const options = ["Joule", "Newton", "Watt", "Pascal"];
      for (let index = 0; index < options.length; index += 1) {
        await page.getByTestId(`option-0-${index}`).fill(options[index]!);
      }
      await page.getByTestId("correct-0-1").check();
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

      await page.getByTestId("start-attempt").click();
      await page.waitForURL(/\/attempts\/[0-9a-f-]+/, { timeout: 30_000 });

      await expect(page.getByTestId("runner-question")).toBeVisible();
      await expect(page.getByText(/left in section/)).toBeVisible();
      await expect(page.getByText("Section palette")).toBeVisible();
      await page.getByTestId("answer-option-0-1").click();
      await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 15_000 });

      await page.reload({ waitUntil: "networkidle" });
      await expect(page.getByTestId("answer-option-0-1")).toHaveAttribute("aria-pressed", "true", {
        timeout: 15_000,
      });
      await expect(page.getByText(/left in section/)).toBeVisible();

      await page.waitForTimeout(1_000);
      await page.evaluate(() => {
        document.dispatchEvent(new Event("paste", { bubbles: true }));
      });
      await expect(page.getByTestId("integrity-signal-count")).toHaveText(/[1-9]\d*/, {
        timeout: 10_000,
      });

      await page.getByTestId("submit-attempt").click();
      await page.getByTestId("confirm-submit").click();

      await page.waitForURL(/\/attempts\/[0-9a-f-]+\/results/, { timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByText("100%").first()).toBeVisible();
      await expect(page.getByText("Correct", { exact: true }).first()).toBeVisible();
      await expect(page.getByText("Newton").first()).toBeVisible();
      await expect(page.getByText("Integrity signals")).toBeVisible();

      await page.goto("/dashboard/attempts", { waitUntil: "networkidle" });
      await expect(page.getByText(title).first()).toBeVisible();
      await expect(page.getByText("100%").first()).toBeVisible();
    } finally {
      await fetch(`${projectUrl}/auth/v1/admin/users/${userId}`, {
        method: "DELETE",
        headers: adminHeaders,
      }).catch(() => {});
    }
  });
});
