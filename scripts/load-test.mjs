#!/usr/bin/env node
/**
 * Lightweight, dependency-free public-route load smoke test.
 *
 *   npm run load:test
 *   LOAD_TEST_URL=https://your-preview.vercel.app LOAD_TEST_CONCURRENCY=8 npm run load:test
 *
 * Only unauthenticated GET routes are used by default. Run against a local or
 * preview deployment first; do not point aggressive settings at production
 * Supabase Free / Vercel Hobby quotas.
 */

const baseUrl = (
  process.env.LOAD_TEST_URL ??
  process.env.APP_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  "http://localhost:3000"
).replace(/\/$/, "");

const routes = (process.env.LOAD_TEST_ROUTES ?? "/,/discover,/leaderboard,/api/health")
  .split(",")
  .map((route) => route.trim())
  .filter(Boolean)
  .map((route) => (route.startsWith("/") ? route : `/${route}`));

function positiveNumber(raw, fallback, label) {
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    console.error(`${label} must be a positive number (got ${JSON.stringify(raw)}).`);
    process.exit(1);
  }
  return value;
}

const durationSeconds = positiveNumber(
  process.env.LOAD_TEST_DURATION_SECONDS,
  15,
  "LOAD_TEST_DURATION_SECONDS",
);
const concurrency = Math.floor(
  positiveNumber(process.env.LOAD_TEST_CONCURRENCY, 5, "LOAD_TEST_CONCURRENCY"),
);
const timeoutMs = positiveNumber(process.env.LOAD_TEST_TIMEOUT_MS, 10_000, "LOAD_TEST_TIMEOUT_MS");
const maxP95Ms = positiveNumber(process.env.LOAD_TEST_MAX_P95_MS, 2_500, "LOAD_TEST_MAX_P95_MS");
const maxErrorRate = Number(process.env.LOAD_TEST_MAX_ERROR_RATE ?? "0.01");
if (!Number.isFinite(maxErrorRate) || maxErrorRate < 0 || maxErrorRate > 1) {
  console.error("LOAD_TEST_MAX_ERROR_RATE must be between 0 and 1.");
  process.exit(1);
}

if (routes.length === 0) {
  console.error("LOAD_TEST_ROUTES must include at least one route.");
  process.exit(1);
}

const latencies = [];
const statuses = new Map();
let networkErrors = 0;
const startedAt = Date.now();
const deadline = startedAt + durationSeconds * 1000;
let requestCounter = 0;
const workerErrors = [];

function percentile(sorted, fraction) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1);
  return sorted[Math.max(0, index)];
}

async function worker() {
  while (Date.now() < deadline) {
    const route = routes[requestCounter % routes.length];
    requestCounter += 1;
    const url = `${baseUrl}${route}`;
    const start = performance.now();
    try {
      const response = await fetch(url, {
        method: "GET",
        redirect: "manual",
        headers: { "user-agent": "ExamForgeLoadTest/1.0" },
        signal: AbortSignal.timeout(timeoutMs),
      });
      statuses.set(response.status, (statuses.get(response.status) ?? 0) + 1);
      await response.arrayBuffer().catch(() => undefined);
    } catch (error) {
      networkErrors += 1;
      if (workerErrors.length < 5) {
        workerErrors.push(`${route}: ${error instanceof Error ? error.message : String(error)}`);
      }
    } finally {
      latencies.push(performance.now() - start);
    }
  }
}

console.log(`Load smoke: ${baseUrl}`);
console.log(
  `Routes: ${routes.join(", ")} · concurrency ${concurrency} · duration ${durationSeconds}s`,
);

await Promise.all(Array.from({ length: concurrency }, () => worker()));

const elapsedSeconds = Math.max(0.001, (Date.now() - startedAt) / 1000);
const sorted = [...latencies].sort((a, b) => a - b);
const total = latencies.length;
const serverErrors =
  (statuses.get(500) ?? 0) +
  (statuses.get(502) ?? 0) +
  (statuses.get(503) ?? 0) +
  (statuses.get(504) ?? 0);
let clientErrors = 0;
for (const [status, count] of statuses.entries()) {
  if (status >= 400 && status < 500) clientErrors += count;
}
const errorCount = networkErrors + serverErrors + clientErrors;
const errorRate = total === 0 ? 1 : errorCount / total;
const meanMs = total === 0 ? 0 : sorted.reduce((sum, value) => sum + value, 0) / total;
const summary = {
  requests: total,
  rps: Number((total / elapsedSeconds).toFixed(2)),
  errors: errorCount,
  errorRate: Number((errorRate * 100).toFixed(2)),
  latencyMs: {
    mean: Math.round(meanMs),
    p50: Math.round(percentile(sorted, 0.5)),
    p95: Math.round(percentile(sorted, 0.95)),
    p99: Math.round(percentile(sorted, 0.99)),
    max: Math.round(sorted[sorted.length - 1] ?? 0),
  },
  statuses: Object.fromEntries([...statuses.entries()].sort(([a], [b]) => a - b)),
};
console.log(JSON.stringify(summary, null, 2));
if (workerErrors.length > 0) {
  console.log("Sample transport errors:");
  for (const line of workerErrors) console.log(`  - ${line}`);
}

const failed =
  total === 0 ||
  errorRate > maxErrorRate ||
  summary.latencyMs.p95 > maxP95Ms ||
  summary.statuses["500"] > 0;

if (failed) {
  console.error(
    `Load smoke FAILED (requests ${total}, p95 ${summary.latencyMs.p95}ms vs limit ${maxP95Ms}ms, error rate ${summary.errorRate}% vs limit ${(maxErrorRate * 100).toFixed(2)}%, server errors ${serverErrors}).`,
  );
  process.exitCode = 1;
} else {
  console.log(
    `Load smoke passed (p95 ≤ ${maxP95Ms}ms, error rate ≤ ${(maxErrorRate * 100).toFixed(2)}%).`,
  );
}
