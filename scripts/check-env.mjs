/**
 * Safe environment checker for ExamForge.
 *
 *   npm run env:check
 *
 * Validates the shapes of the Supabase keys (decoding the JWTs), parses the
 * Postgres URL without printing the password, pings Auth and the database,
 * and reports what is missing. Never prints secret values.
 */

import postgres from "postgres";

const problems = [];
const warnings = [];
const ok = [];
const env = process.env;

const redact = (value) => {
  if (!value) return "(missing)";
  if (value.length <= 10) return `${"*".repeat(value.length)} (${value.length} chars)`;
  return `${value.slice(0, 4)}…${value.slice(-4)} (${value.length} chars)`;
};

function decodeJwt(token) {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function checkKey(name, expectedRole, expectedRef) {
  const value = (env[name] ?? "").trim();
  if (!value) {
    problems.push(`${name} is empty`);
    return null;
  }

  // Supabase's newer API keys (2025+) are opaque strings, not JWTs.
  if (value.startsWith("sb_publishable_") || value.startsWith("sb_secret_")) {
    const isSecret = value.startsWith("sb_secret_");
    const expectedSecret = expectedRole === "service_role";

    if (isSecret !== expectedSecret) {
      problems.push(
        `${name} is a ${isSecret ? "secret" : "publishable"} key but should be a ${expectedSecret ? "secret" : "publishable"} key`,
      );
    }
    if (value.length < 30) {
      problems.push(`${name} looks truncated (${value.length} chars)`);
    }

    ok.push(`${name} ${redact(value)} · format=new · type=${isSecret ? "secret" : "publishable"}`);
    return { value, type: isSecret ? "secret" : "publishable" };
  }

  const payload = decodeJwt(value);
  if (!payload) {
    problems.push(
      `${name} is neither a JWT nor a Supabase key (expected eyJ…, sb_publishable_… or sb_secret_…)`,
    );
    return null;
  }

  if (payload.role !== expectedRole) {
    problems.push(`${name} has role "${payload.role}", expected "${expectedRole}"`);
  }

  if (expectedRef && payload.ref && payload.ref !== expectedRef) {
    problems.push(`${name} belongs to project "${payload.ref}", not "${expectedRef}"`);
  }

  if (typeof payload.exp === "number" && payload.exp * 1000 < Date.now()) {
    warnings.push(`${name} is expired (exp ${new Date(payload.exp * 1000).toISOString()})`);
  }

  ok.push(`${name} ${redact(value)} · role=${payload.role} · ref=${payload.ref ?? "n/a"}`);
  return { value, type: "jwt" };
}

const projectUrl = (env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const urlMatch = projectUrl.match(/^https:\/\/([a-z0-9]+)\.supabase\.co$/);

if (!projectUrl) {
  problems.push("NEXT_PUBLIC_SUPABASE_URL is empty");
} else if (!urlMatch) {
  problems.push(`NEXT_PUBLIC_SUPABASE_URL is not a Supabase project URL: ${projectUrl}`);
} else {
  ok.push(`Project URL https://${urlMatch[1]}.supabase.co`);
}

if (env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY) {
  problems.push(
    "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY must not exist — rename it without the prefix",
  );
}

checkKey("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon", urlMatch?.[1]);
checkKey("SUPABASE_SERVICE_ROLE_KEY", "service_role", urlMatch?.[1]);
const anonKey = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
const secretKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

const databaseUrl = (env.DATABASE_URL ?? "").trim();
let parsedUrl = null;

if (!databaseUrl) {
  problems.push("DATABASE_URL is empty");
} else {
  try {
    parsedUrl = new URL(databaseUrl);
    if (!/^postgres(ql)?:$/.test(parsedUrl.protocol)) {
      problems.push(`DATABASE_URL protocol is ${parsedUrl.protocol}, expected postgresql:`);
    }
    if (!parsedUrl.password) {
      problems.push("DATABASE_URL has no password");
    } else if (parsedUrl.password.includes("[") || parsedUrl.password.includes("]")) {
      problems.push("DATABASE_URL still contains the [YOUR-DATABASE-PASSWORD] placeholder");
    }
    if (!parsedUrl.searchParams.get("sslmode") && parsedUrl.hostname !== "localhost") {
      warnings.push("DATABASE_URL has no ?sslmode=require (the client enforces TLS anyway)");
    }
    if (parsedUrl.username === "postgres" && parsedUrl.hostname.includes(".pooler.supabase.com")) {
      warnings.push(
        'Pooler URL should use username "postgres.<project-ref>", not "postgres" — copy it from Connect → Session pooler',
      );
    }
    ok.push(
      `DATABASE_URL host=${parsedUrl.hostname}:${parsedUrl.port || 5432} db=${parsedUrl.pathname.replace("/", "")} user=${parsedUrl.username} password=${redact(parsedUrl.password)}`,
    );
  } catch {
    problems.push("DATABASE_URL is not a valid URI");
  }
}

console.log("\nExamForge environment check\n───────────────────────────");
for (const line of ok) console.log(`  ok     ${line}`);
for (const line of warnings) console.log(`  warn   ${line}`);
for (const line of problems) console.log(`  FAIL   ${line}`);

// Auth health ---------------------------------------------------------------
if (projectUrl && anonKey) {
  try {
    const response = await fetch(`${projectUrl}/auth/v1/health`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) {
      ok.push(`Supabase Auth reachable (HTTP ${response.status})`);
      console.log(`  ok     Supabase Auth reachable (HTTP ${response.status})`);
    } else {
      problems.push(`Supabase Auth returned HTTP ${response.status}`);
      console.log(`  FAIL   Supabase Auth returned HTTP ${response.status}`);
    }
  } catch (error) {
    warnings.push(`Supabase Auth unreachable: ${error.message}`);
    console.log(`  warn   Supabase Auth unreachable: ${error.message}`);
  }
}

// Live key check: a password grant with fake credentials must reach Auth and
// come back as "invalid credentials" (400), not "invalid API key" (401).
if (projectUrl && anonKey) {
  try {
    const response = await fetch(`${projectUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: anonKey, "content-type": "application/json" },
      body: JSON.stringify({ email: "probe@example.com", password: "not-a-real-password" }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 400 || response.status === 422) {
      console.log(`  ok     Publishable key accepted by Auth (HTTP ${response.status})`);
    } else {
      problems.push(`Publishable key rejected by Auth (HTTP ${response.status})`);
      console.log(`  FAIL   Publishable key rejected by Auth (HTTP ${response.status})`);
    }
  } catch (error) {
    warnings.push(`Publishable key check skipped: ${error.message}`);
    console.log(`  warn   Publishable key check skipped: ${error.message}`);
  }
}

if (projectUrl && secretKey) {
  try {
    const response = await fetch(`${projectUrl}/auth/v1/admin/users?page=1&per_page=1`, {
      headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) {
      console.log(`  ok     Secret key accepted by the Auth admin API (HTTP ${response.status})`);
    } else {
      problems.push(`Secret key rejected by the Auth admin API (HTTP ${response.status})`);
      console.log(`  FAIL   Secret key rejected by the Auth admin API (HTTP ${response.status})`);
    }
  } catch (error) {
    warnings.push(`Auth admin check skipped: ${error.message}`);
    console.log(`  warn   Auth admin check skipped: ${error.message}`);
  }
}

// Gemini ---------------------------------------------------------------------
if (env.GEMINI_API_KEY) {
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
      headers: { "x-goog-api-key": env.GEMINI_API_KEY },
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) {
      const payload = await response.json();
      const names = Array.isArray(payload.models) ? payload.models.map((m) => m.name) : [];
      const flash = names.find((name) => name.includes("flash"));
      console.log(
        `  ok     Gemini key accepted · ${names.length} models${flash ? ` · ${flash.replace("models/", "")}` : ""}`,
      );
    } else {
      problems.push(`Gemini key rejected (HTTP ${response.status})`);
      console.log(`  FAIL   Gemini key rejected (HTTP ${response.status})`);
    }
  } catch (error) {
    warnings.push(`Gemini check skipped: ${error.message}`);
    console.log(`  warn   Gemini check skipped: ${error.message}`);
  }
} else {
  warnings.push("GEMINI_API_KEY is empty (required in Phase 2)");
}

// Database ------------------------------------------------------------------
let db = null;
if (parsedUrl && parsedUrl.password && !parsedUrl.password.includes("[")) {
  const isLocal = ["localhost", "127.0.0.1", "::1"].includes(parsedUrl.hostname);
  try {
    db = postgres(databaseUrl, {
      max: 1,
      connect_timeout: 15,
      onnotice: () => {},
      ...(isLocal ? {} : { ssl: "require" }),
    });

    const [info] = await db`
      select
        current_database() as database,
        current_user as db_user,
        (select count(*)::int from information_schema.tables where table_schema = 'public') as tables,
        to_regclass('auth.users')::text as auth_users
    `;

    console.log(
      `  ok     Database reachable · db=${info.database} user=${info.db_user} public_tables=${info.tables} auth.users=${info.auth_users ?? "missing"}`,
    );
    ok.push("Database reachable");

    const applied = await db`
      select table_name
      from information_schema.tables
      where table_schema = 'public'
        and table_name in ('profiles', 'tests', 'questions', 'attempts')
      order by table_name
    `;
    if (applied.length === 0) {
      warnings.push("ExamForge tables are not created yet — run npm run db:migrate");
      console.log("  warn   ExamForge tables are not created yet → npm run db:migrate");
    } else {
      console.log(`  ok     Existing core tables: ${applied.map((r) => r.table_name).join(", ")}`);
    }
  } catch (error) {
    const message = String(error.message ?? error);
    problems.push(`Database connection failed: ${message}`);
    console.log(`  FAIL   Database connection failed: ${message}`);
    if (/ENOTFOUND|ETIMEDOUT|ECONNREFUSED|IPv6|getaddrinfo/i.test(message)) {
      console.log(
        "         Hint: try the Session pooler connection string (Connect → Session pooler → URI).",
      );
    }
  } finally {
    if (db) await db.end({ timeout: 5 }).catch(() => {});
  }
}

console.log("───────────────────────────");
console.log(
  `${problems.length} problem(s), ${warnings.length} warning(s), ${ok.length} check(s) passed\n`,
);

process.exit(problems.length > 0 ? 1 : 0);
