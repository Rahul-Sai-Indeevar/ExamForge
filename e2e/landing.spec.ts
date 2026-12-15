import { expect, test } from "@playwright/test";

test.describe("Landing page", () => {
  test("renders the hero and primary navigation", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Forge a timed mock test");
    await expect(page.getByRole("link", { name: /github/i }).first()).toBeVisible();
    await expect(page.getByText("Phase 0 complete", { exact: false })).toBeVisible();
  });

  test("shows the roadmap phases", async ({ page }) => {
    await page.goto("/#roadmap");

    await expect(page.getByRole("heading", { name: /built phase by phase/i })).toBeVisible();
    await expect(page.getByText("Vertical slice", { exact: false })).toBeVisible();
  });
});

test.describe("Health endpoint", () => {
  test("reports ok", async ({ request }) => {
    const response = await request.get("/api/health");

    expect(response.ok()).toBeTruthy();
    await expect(response.json()).resolves.toMatchObject({
      status: "ok",
      service: "examforge-web",
    });
  });
});
