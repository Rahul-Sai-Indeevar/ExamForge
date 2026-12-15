/**
 * Apply hand-written SQL files (RLS policies, triggers) to the database.
 *
 *   node --env-file=.env scripts/apply-sql.mjs packages/db/sql/auth-trigger.sql packages/db/sql/rls.sql
 *
 * Files are applied inside a transaction, one file at a time, and the script
 * is safe to re-run because the SQL itself is written to be idempotent.
 */

import { readFile } from "node:fs/promises";
import postgres from "postgres";

const files = process.argv.slice(2);

if (files.length === 0) {
  console.error("Usage: node --env-file=.env scripts/apply-sql.mjs <file.sql> [...more]");
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const isLocal = /(^|@)(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(url);
const hasSslMode = /[?&]sslmode=/.test(url);

const sql = postgres(url, {
  max: 1,
  connect_timeout: 20,
  onnotice: () => {},
  ...(isLocal || hasSslMode ? {} : { ssl: "require" }),
});

let failed = false;

try {
  for (const file of files) {
    const contents = await readFile(file, "utf8");
    process.stdout.write(`Applying ${file} … `);
    try {
      await sql.begin(async (tx) => {
        await tx.unsafe(contents);
      });
      console.log("ok");
    } catch (error) {
      failed = true;
      console.log("FAILED");
      console.error(`\n${error.message}\n`);
      break;
    }
  }
} finally {
  await sql.end({ timeout: 5 }).catch(() => {});
}

process.exit(failed ? 1 : 0);
