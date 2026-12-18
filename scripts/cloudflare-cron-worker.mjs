/**
 * Free Cloudflare Worker cron example for draining the ExamForge parse queue.
 *
 * Setup:
 * 1. Create a Cloudflare Worker and paste this module as its entrypoint.
 * 2. Add Worker secrets/variables: APP_URL (e.g. https://examforge.vercel.app)
 *    and CRON_SECRET (same value as the Next.js deployment).
 * 3. Add a Cron Trigger (for example every 2 minutes).
 *
 * The Worker calls the same authenticated endpoint as `npm run worker:tick`;
 * queued retries and stale locks are processed without a paid job runner.
 */
export default {
  async scheduled(_event, env, ctx) {
    const appUrl = env.APP_URL;
    const secret = env.CRON_SECRET;
    if (!appUrl || !secret) {
      throw new Error("APP_URL and CRON_SECRET Worker variables are required.");
    }

    ctx.waitUntil(
      fetch(`${appUrl}/api/jobs/tick?limit=1`, {
        method: "POST",
        headers: { authorization: `Bearer ${secret}` },
      }).then(async (response) => {
        if (!response.ok) {
          console.error("Parse queue tick failed:", response.status, await response.text());
        }
      }),
    );
  },
};
