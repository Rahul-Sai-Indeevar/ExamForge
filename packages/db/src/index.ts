import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

let cached: ReturnType<typeof createDb> | null = null;

export function createDb(url: string) {
  const isLocal = /(^|@)(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(url);
  const hasSslMode = /[?&]sslmode=/.test(url);

  const client = postgres(url, {
    prepare: false,
    max: 1,
    // Supabase requires TLS. Enforce it for remote hosts unless the URL
    // already carries an explicit sslmode.
    ...(isLocal || hasSslMode ? {} : { ssl: "require" as const }),
  });

  return drizzle(client, { schema, casing: "snake_case" });
}

/**
 * Lazily created database client.
 *
 * Lazy so that importing this package during a build (or on the landing page)
 * never requires DATABASE_URL to be present.
 */
export function getDb() {
  if (!cached) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not set. Add it to your environment to use the database.");
    }
    cached = createDb(url);
  }
  return cached;
}

export * from "./schema";
