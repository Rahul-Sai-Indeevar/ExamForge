/**
 * End-to-end verification of the Phase 1 auth wiring.
 *
 *   node --env-file=.env scripts/verify-auth.mjs
 *
 * 1. Checks that RLS policies, the signup trigger and the auth.users FK exist.
 * 2. Creates a temporary auth user through the Admin API.
 * 3. Verifies the trigger created a profile row.
 * 4. Deletes the user and verifies the profile cascaded away.
 *
 * Uses the service-role key and never prints secrets.
 */

import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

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

let failed = false;
const check = (label, condition, detail = "") => {
  console.log(`  ${condition ? "ok  " : "FAIL"}  ${label}${detail ? ` · ${detail}` : ""}`);
  if (!condition) failed = true;
};

try {
  console.log("\nPhase 1 auth verification\n─────────────────────────");

  const [policies] = await sql`
    select count(*)::int as count from pg_policies where schemaname = 'public'
  `;
  check("RLS policies applied", policies.count >= 10, `${policies.count} policies`);

  const [trigger] = await sql`
    select count(*)::int as count from pg_trigger where tgname = 'on_auth_user_created'
  `;
  check("Signup trigger exists", trigger.count === 1);

  const [foreignKey] = await sql`
    select count(*)::int as count from pg_constraint where conname = 'profiles_id_fkey'
  `;
  check("profiles → auth.users FK exists", foreignKey.count === 1);

  const email = `phase1-probe-${Date.now()}@examforge.test`;
  const created = await fetch(`${projectUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      email,
      password: "ProbePass123!",
      email_confirm: true,
      user_metadata: { username: "phase1probe", display_name: "Phase One Probe" },
    }),
  });

  const body = await created.json();
  if (!created.ok || !body.id) {
    check("Create temporary auth user", false, JSON.stringify(body).slice(0, 180));
    throw new Error("Aborting: could not create probe user");
  }
  check("Create temporary auth user", true, `id=${String(body.id).slice(0, 8)}…`);

  const [profile] = await sql`
    select username, display_name from public.profiles where id = ${body.id}
  `;
  check(
    "Trigger created profile row",
    Boolean(profile),
    profile ? `${profile.username} / ${profile.display_name}` : "missing",
  );

  const [authUser] = await sql`
    select count(*)::int as count from auth.users where id = ${body.id}
  `;
  check("Auth user exists", authUser.count === 1);

  const deleted = await fetch(`${projectUrl}/auth/v1/admin/users/${body.id}`, {
    method: "DELETE",
    headers: adminHeaders,
  });
  check("Delete temporary user", deleted.ok, `HTTP ${deleted.status}`);

  const [after] = await sql`
    select count(*)::int as count from public.profiles where id = ${body.id}
  `;
  check("Profile cascaded on delete", after.count === 0);
} catch (error) {
  failed = true;
  console.error(`\nUnexpected error: ${error.message}`);
} finally {
  await sql.end({ timeout: 5 }).catch(() => {});
}

console.log("─────────────────────────");
console.log(failed ? "Verification failed\n" : "All auth checks passed\n");
process.exit(failed ? 1 : 0);
