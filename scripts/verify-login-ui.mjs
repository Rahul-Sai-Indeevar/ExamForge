/**
 * Full-stack login smoke test for Phase 1.
 *
 *   node --env-file=.env scripts/verify-login-ui.mjs
 *
 * Requires the dev server on NEXT_PUBLIC_APP_URL (default http://localhost:3000).
 *
 * 1. Creates a temporary user through the Admin API (signup is verified
 *    separately by verify-auth.mjs).
 * 2. Logs in through the real UI, which exercises the server action, session
 *    cookies, middleware refresh and the server-rendered dashboard.
 * 3. Asserts the dashboard greets the user and shows the Phase 1 badge.
 * 4. Saves a screenshot when SCREENSHOT_PATH is set.
 * 5. Always deletes the temporary user and verifies the profile cascaded.
 */

import { chromium } from "playwright";
import postgres from "postgres";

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

const email = `ui-probe-${Date.now()}@examforge.test`;
const password = "UiProbePass123!";
let userId = null;
let signupUserId = null;
let browser = null;
let failed = false;

const check = (label, condition, detail = "") => {
  console.log(`  ${condition ? "ok  " : "FAIL"}  ${label}${detail ? ` · ${detail}` : ""}`);
  if (!condition) failed = true;
};

try {
  console.log("\nPhase 1 login UI verification\n─────────────────────────────");

  const created = await fetch(`${projectUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { username: "uiprobe", display_name: "UI Probe" },
    }),
  });

  const body = await created.json();
  if (!created.ok || !body.id) {
    throw new Error(`Could not create probe user: ${JSON.stringify(body).slice(0, 180)}`);
  }
  userId = body.id;
  check("Temporary user created", true, `id=${userId.slice(0, 8)}…`);

  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

  await page.goto(`${appUrl}/login`, { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();

  await page.waitForURL("**/dashboard", { timeout: 30_000 });
  check("Redirected to dashboard after login", true, page.url());

  const heading = page.getByRole("heading", { level: 1 });
  await heading.waitFor({ timeout: 15_000 });
  const headingText = (await heading.textContent()) ?? "";
  check("Dashboard greets the user", /welcome,\s*ui/i.test(headingText), headingText.trim());

  const badgeVisible = await page.getByText("Phase 9 · Launch hardening live").isVisible();
  check("Phase 9 badge rendered", badgeVisible);

  const profileLine = await page.getByText("@uiprobe").first().isVisible();
  check("Profile username shown in sidebar", profileLine);

  if (process.env.SCREENSHOT_PATH) {
    await page.screenshot({ path: process.env.SCREENSHOT_PATH, fullPage: true });
    check("Screenshot saved", true, process.env.SCREENSHOT_PATH);
  }

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(`${appUrl}/`, { timeout: 30_000 });
  check("Sign out returns to the landing page", true);

  await page.goto(`${appUrl}/dashboard`, { waitUntil: "networkidle" });
  check("Protected route redirects after sign out", page.url().includes("/login"));

  // -------------------------------------------------------------------------
  // Signup through the real form
  // -------------------------------------------------------------------------
  const signupEmail = `signup-probe-${Date.now()}@examforge.test`;
  const signupUsername = `signupprobe${Date.now().toString().slice(-6)}`;
  const signupPassword = "SignupProbe123!";

  const signupPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await signupPage.goto(`${appUrl}/signup`, { waitUntil: "networkidle" });
  await signupPage.getByLabel("Username").fill(signupUsername);
  await signupPage.getByLabel("Email").fill(signupEmail);
  await signupPage.getByLabel("Password").fill(signupPassword);
  await signupPage.getByRole("button", { name: "Create account" }).click();

  await signupPage.waitForURL("**/dashboard", { timeout: 30_000 });
  check("Signup redirects to dashboard", true, signupPage.url());

  const signupHeading = (await signupPage.getByRole("heading", { level: 1 }).textContent()) ?? "";
  check(
    "Signup dashboard greets the new user",
    signupHeading.toLowerCase().includes(signupUsername.toLowerCase()),
    signupHeading.trim(),
  );

  const [signupProfile] = await sql`
    select id, username from public.profiles where username = ${signupUsername}
  `;
  signupUserId = signupProfile?.id ?? null;
  check(
    "Signup created a profile row",
    Boolean(signupUserId),
    signupProfile ? `@${signupProfile.username}` : "missing",
  );

  if (process.env.SIGNUP_SCREENSHOT_PATH) {
    await signupPage.screenshot({ path: process.env.SIGNUP_SCREENSHOT_PATH, fullPage: true });
    check("Signup screenshot saved", true, process.env.SIGNUP_SCREENSHOT_PATH);
  }

  await signupPage.context().close();
} catch (error) {
  failed = true;
  console.error(`\nUnexpected error: ${error.message}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (userId) {
    const deleted = await fetch(`${projectUrl}/auth/v1/admin/users/${userId}`, {
      method: "DELETE",
      headers: adminHeaders,
    }).catch(() => null);
    check("Temporary user deleted", Boolean(deleted?.ok), deleted ? `HTTP ${deleted.status}` : "");

    const [after] = await sql`
      select count(*)::int as count from public.profiles where id = ${userId}
    `;
    check("Profile cascaded on delete", after.count === 0);
  }
  if (signupUserId) {
    const deleted = await fetch(`${projectUrl}/auth/v1/admin/users/${signupUserId}`, {
      method: "DELETE",
      headers: adminHeaders,
    }).catch(() => null);
    check(
      "Signup test user deleted",
      Boolean(deleted?.ok),
      deleted ? `HTTP ${deleted.status}` : "",
    );

    const [after] = await sql`
      select count(*)::int as count from public.profiles where id = ${signupUserId}
    `;
    check("Signup profile cascaded on delete", after.count === 0);
  }
  await sql.end({ timeout: 5 }).catch(() => {});
}

console.log("─────────────────────────────");
console.log(failed ? "Login UI verification failed\n" : "All login UI checks passed\n");
process.exit(failed ? 1 : 0);
