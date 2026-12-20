import { expect, test } from "@playwright/test";

test.describe("Landing page", () => {
  test("renders the hero and primary navigation", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Forge a timed mock test");
    await expect(page.getByRole("link", { name: /github/i }).first()).toBeVisible();
    await expect(page.getByText("Phase 9", { exact: false }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /^privacy$/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /^content policy$/i })).toBeVisible();
  });

  test("shows the roadmap phases", async ({ page }) => {
    await page.goto("/#roadmap");

    await expect(page.getByRole("heading", { name: /built phase by phase/i })).toBeVisible();
    await expect(page.getByText("Vertical slice", { exact: false })).toBeVisible();
  });
});

test.describe("Public community pages", () => {
  test("discover and leaderboard render without an account", async ({ page }) => {
    test.skip(!process.env.DATABASE_URL, "Database is not configured");
    await page.goto("/discover", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Find your next mock test");
    await expect(page.getByTestId("discover-search")).toBeVisible();

    await page.goto("/leaderboard", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Ranked by percentile points",
    );
  });

  test("exposes crawlable discovery routes", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.ok()).toBeTruthy();
    const robotsText = await robots.text();
    expect(robotsText).toContain("Sitemap:");
    expect(robotsText).toContain("/discover");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBeTruthy();
    const sitemapText = await sitemap.text();
    expect(sitemapText).toContain("/discover");
    expect(sitemapText).toContain("/leaderboard");
    expect(sitemapText).toContain("/privacy");
    expect(sitemapText).toContain("/terms");
    expect(sitemapText).toContain("/content-policy");
  });
});

test.describe("Health endpoint", () => {
  test("reports ok", async ({ request }) => {
    const response = await request.get("/api/health");

    expect(response.ok()).toBeTruthy();
    await expect(response.json()).resolves.toMatchObject({
      status: "ok",
      service: "examforge-web",
      phase: "9",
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
