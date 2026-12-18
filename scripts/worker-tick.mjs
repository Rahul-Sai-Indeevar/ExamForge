const baseUrl = process.env.APP_URL ?? "http://localhost:3000";
const secret = process.env.CRON_SECRET ?? process.env.JOB_WORKER_SECRET;
const limit = process.argv[2] ?? "1";

const headers = {};
if (secret) headers.authorization = `Bearer ${secret}`;

const response = await fetch(`${baseUrl}/api/jobs/tick?limit=${encodeURIComponent(limit)}`, {
  method: "POST",
  headers,
});

const body = await response.text();
console.log(body);
if (!response.ok) process.exitCode = 1;
