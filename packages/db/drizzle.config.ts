import { config as loadEnv } from "dotenv";
import { fileURLToPath } from "node:url";
import { defineConfig } from "drizzle-kit";

// The Drizzle CLI runs with cwd=packages/db, so load the repo-root .env.
loadEnv({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });
loadEnv();

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/examforge",
  },
  casing: "snake_case",
  verbose: true,
  strict: true,
});
