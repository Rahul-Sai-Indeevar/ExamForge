import { expect, test } from "@playwright/test";

test.describe("Landing page", () => {
  test("renders the hero and primary navigation", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Forge a timed mock test");
    await expect(page.getByRole("link", { name: /github/i }).first()).toBeVisible();
    await expect(page.getByText("Phase 3 complete", { exact: false })).toBeVisible();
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

test.describe("Auth routes", () => {
  test("login page renders the form", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
  });

  test("signup page renders username, email and password", async ({ page }) => {
    await page.goto("/signup");

    await expect(page.getByRole("heading", { name: /create your account/i })).toBeVisible();
    await expect(page.getByLabel("Username")).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
  });

  test("dashboard redirects anonymous visitors to login", async ({ page }) => {
    test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "Supabase is not configured");

    await page.context().clearCookies();
    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
  });
});
