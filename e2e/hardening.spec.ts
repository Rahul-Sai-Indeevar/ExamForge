import { expect, test } from "@playwright/test";

test.describe("Launch hardening surfaces", () => {
  test("legal, privacy and content-policy pages are reachable from the landing footer", async ({
    page,
  }) => {
    await page.goto("/");
    const privacyLink = page.getByRole("link", { name: /^privacy$/i }).first();
    await expect(privacyLink).toHaveAttribute("href", "/privacy");

    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1, name: /privacy policy/i })).toBeVisible();
    await expect(page.getByText(/Google Gemini/i).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /content policy/i }).first()).toBeVisible();

    await page.goto("/terms");
    await expect(page.getByRole("heading", { level: 1, name: /terms of service/i })).toBeVisible();
    await expect(page.getByText(/AI features and exam quality/i)).toBeVisible();

    await page.goto("/content-policy");
    await expect(
      page.getByRole("heading", { level: 1, name: /content policy & takedown/i }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: /how to report a public test/i })).toBeVisible();
  });

  test("password recovery routes render without exposing account existence", async ({ page }) => {
    await page.goto("/login");
    const forgotLink = page.getByRole("link", { name: /forgot password\?/i });
    await expect(forgotLink).toHaveAttribute("href", "/forgot-password");
    await forgotLink.click();

    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(
      page.getByRole("heading", { level: 1, name: /reset your password/i }),
    ).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByText(/do not reveal whether an email is registered/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /back to log in/i })).toBeVisible();

    await page.goto("/reset-password");
    await expect(
      page.getByRole("heading", { level: 1, name: /choose a new password/i }),
    ).toBeVisible();
    await expect(page.getByText(/invalid or has expired/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /request a new reset link/i })).toBeVisible();
  });

  test("PWA manifest, icons, service worker and offline fallback are served", async ({
    request,
  }) => {
    const manifestResponse = await request.get("/manifest.webmanifest");
    expect(manifestResponse.ok()).toBeTruthy();
    const manifest = (await manifestResponse.json()) as {
      name?: string;
      start_url?: string;
      display?: string;
      icons?: Array<{ src?: string; sizes?: string }>;
    };
    expect(manifest.name).toContain("ExamForge");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons?.some((icon) => icon.src === "/icons/icon-192.png")).toBeTruthy();
    expect(manifest.icons?.some((icon) => icon.src === "/icons/icon-512.png")).toBeTruthy();

    const iconResponse = await request.get("/icons/icon-192.png");
    expect(iconResponse.ok()).toBeTruthy();
    expect(iconResponse.headers()["content-type"]).toContain("image/png");

    const swResponse = await request.get("/sw.js");
    expect(swResponse.ok()).toBeTruthy();
    const swText = await swResponse.text();
    expect(swText).toContain("/offline.html");
    expect(swText).toContain('addEventListener("fetch"');

    const offlineResponse = await request.get("/offline.html");
    expect(offlineResponse.ok()).toBeTruthy();
    expect(await offlineResponse.text()).toContain("You are offline");
  });

  test("skip link is the first focusable control and targets main content", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#main-content")).toBeVisible();

    await page.keyboard.press("Tab");
    const skipLink = page.locator(".skip-link");
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeVisible();

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main-content$/);
  });

  test("registered service worker shows offline fallback when a navigation fails", async ({
    page,
    context,
  }) => {
    test.skip(
      process.env.PLAYWRIGHT_PRODUCTION !== "1",
      "Service worker registration is production-only; run against a production build.",
    );

    await page.goto("/");
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

    await context.setOffline(true);
    try {
      await page.goto("/discover");
    } catch {
      // Chromium may reject the navigation promise even when the SW fulfils it.
    }

    await expect(page.getByRole("heading", { name: /you are offline/i })).toBeVisible({
      timeout: 10_000,
    });
    await context.setOffline(false);
  });
});
