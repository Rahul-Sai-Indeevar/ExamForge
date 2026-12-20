# ExamForge launch runbook

Phase 9 launch hardening for the private beta at <https://exam-forge-swart.vercel.app>.
The application-side checklist is implemented, deployed and verified; a few production controls are
owned by the account holder (SMTP delivery, `ADMIN_EMAILS`, and backup/restore drills). Keep this
file and `README.md` section 21 in sync when those are done.

---

## 1. Environment and deployment checklist

Stack: **Vercel Hobby** (`apps/web`, Next.js preset, Node 22) + **Supabase Free**
(Postgres, Auth, Storage) + **Cloudflare Worker cron** (`*/2 * * * *`).

| Variable                                                    | Where it lives                                   | Notes                                                                                        |
| ----------------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`                                       | Vercel Config + local `.env`                     | No trailing slash. Used for auth redirects, canonical URLs and sitemap.                      |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel Config + local `.env`                     | Public Supabase keys.                                                                        |
| `SUPABASE_SERVICE_ROLE_KEY`                                 | Vercel Secret + local `.env`                     | Server-only. Never expose to the browser.                                                    |
| `DATABASE_URL`                                              | Vercel Secret + root `.env`                      | Use the Supabase pooler on IPv6-restricted networks.                                         |
| `GEMINI_API_KEY`                                            | Vercel Secret + local `.env`                     | Free-tier Gemini key; AI generation has a separate UTC-day quota.                            |
| `CRON_SECRET` (or `JOB_WORKER_SECRET`)                      | Vercel Secret + Cloudflare Worker + local `.env` | Bearer auth for `POST /api/jobs/tick`. Must match everywhere.                                |
| `ADMIN_EMAILS`                                              | Vercel Secret + local `.env`                     | Comma/whitespace-separated admin emails for `/dashboard/admin`. Empty disables admin access. |
| `APP_URL`                                                   | Cloudflare Worker variable                       | Production origin with **no** trailing slash, for queue tick calls.                          |

Deployment order:

1. **Database first:** `npm run db:migrate` then
   `npm run db:setup` (idempotent RLS, auth trigger, storage buckets and discovery SQL).
   Migration `0006_bored_marauders.sql` creates `telemetry_events`; `rls.sql` enables RLS and
   keeps it server-only.
2. **Environment:** add/confirm all Vercel variables, including `ADMIN_EMAILS` and
   `CRON_SECRET`; redeploy if env changed.
3. **App:** deploy the repo from its root with `npx vercel --prod --yes` while linked to the
   project (the Vercel project Root Directory is already `apps/web`; do **not** add
   `--cwd apps/web` or Vercel resolves `apps/web/apps/web`). Confirm `/api/health` returns
   `{"status":"ok","service":"examforge-web","phase":"9"}`.
4. **Worker:** Cloudflare Worker variables must use
   `APP_URL=https://exam-forge-swart.vercel.app` and the same `CRON_SECRET`; schedule
   `*/2 * * * *`. Check Worker logs for `Parse queue tick ok`.
5. **Smoke:** run the launch checks in section 12 and clean up temporary probe users/tests.

Operational limits to remember: Supabase Free projects pause after about 7 days of inactivity,
and Vercel Hobby serverless functions have a 60-second cap. Keep long PDF imports on the
queue path.

---

## 2. Production email, SMTP and password reset

The app now supports the full recovery flow:

- `/forgot-password` calls `requestPasswordResetAction`, which always returns a generic
  "if an account exists" response (no account enumeration), hashes the email for rate
  limiting (5 requests / 15 min) and asks Supabase Auth to email a recovery link.
- The recovery link redirects to `/auth/callback?code=...&next=/reset-password`; the callback
  only accepts safe same-origin `next` paths (newlines, backslashes and `//` are rejected).
- `/reset-password` requires a valid recovery session, validates and updates the password
  through Supabase `updateUser`, signs out, and redirects to `/login?reset=1`.
- Recovery cancellation/expired links show a clear message with a link to request a new one.

**External setup still required for real delivery** (Resend/SMTP credentials are not in the repo):

1. Create a [Resend](https://resend.com) account and API key, and verify your sender domain
   with the DNS records Resend shows (SPF, DKIM and DMARC as appropriate).
2. In Supabase Dashboard → **Authentication → Emails / SMTP Settings**, enable custom SMTP:
   - Host: `smtp.resend.com`
   - Port: `465` (SSL) or `587` (STARTTLS)
   - Username: `resend`
   - Password: your Resend API key (store as a Supabase secret, not in git)
   - Sender email/name: an address on the verified domain.
3. In **Authentication → URL Configuration**, set the Site URL to
   `https://exam-forge-swart.vercel.app` and add redirect URLs for
   `https://exam-forge-swart.vercel.app/auth/callback` and
   `http://localhost:3000/auth/callback` for local testing. Supabase's reset-password email
   template should use `{{ .ConfirmationURL }}` (or otherwise preserve the redirect).
4. Decide on email-confirmation policy in **Authentication → Providers → Email**. If
   confirmation is enabled, signup returns the "check your inbox" message and confirmation
   links use the same `/auth/callback?next=/dashboard` path. Keep reset-password enabled.
5. **Verify manually:**
   - Sign up/log in with a test account (temporary probe emails are fine; delete after).
   - Request a reset from `/forgot-password`; confirm one email arrives from your domain.
   - Open the link, choose a new password, sign out, then log in with the new password.
   - Reuse an old/expired link and confirm `/reset-password` shows the invalid/expired message.
   - Delete the probe user and any storage/job/attempt rows you created.

Known limitation: until step 2 is completed, password-reset requests return the generic
message but no email is delivered. Email delivery is an account-holder action, not something
the repository can configure.

---

## 3. Moderation and takedown workflow

- Set `ADMIN_EMAILS=you@example.com` in `.env` and Vercel Secret. The allowlist is parsed
  case-insensitively by `src/lib/admin-policy.ts`; matching users see **Admin & reports** in the
  dashboard sidebar and can open `/dashboard/admin`. Non-admins and anonymous users get 404.
- Reporters submit reports from public test pages. Reports are rate-limited (20/hour), stored
  with reason/details/status, and visible only in the protected admin view.
- Triage queue actions:
  - **Start review** → `reviewing`
  - **Dismiss** → `dismissed`
  - **Resolve** → `resolved`
  - **Takedown test** (confirmation dialog) → soft-deletes the test (`deleted_at = now()`,
    `status = 'archived'`) inside a transaction and resolves all open/reviewing reports for
    that test. Public discovery, test pages, leaderboards and sitemap queries filter deleted
    tests.
- Public handling rules and reporter instructions are documented at `/content-policy`
  (linked from the landing/auth footers, test report UI and legal pages). The public route is
  indexable; `/dashboard/admin` is `noindex`.
- Moderation actions are audit-logged in `telemetry_events` as `report_status_updated` and
  `test_takedown` with the admin user id and payload.
- Best practice for rights complaints: capture the test URL, reporter detail and any source
  evidence privately; act promptly; reply via a private channel (public GitHub issues should
  only request private follow-up, not contain sensitive documents). Repeat or serious
  infringers may require account suspension in Supabase Auth/Admin.
- Known limitation: automated owner/applicant notification emails are not sent yet; use the
  owner profile/report context and follow up manually during beta.

---

## 4. Rate limits

All limits are fixed-window counters in Postgres (`rate_limits`), implemented in
`src/lib/rate-limit.ts` with policies in `src/lib/rate-limit-policy.ts`. Keys hash the
subject (email/user id) with SHA-256 and truncate it; raw emails are not stored in the table.
The limiter fails open with a server error log if the database is temporarily unavailable so
throttling cannot take down core actions.

| Scope                 | Default limit          | Window     |
| --------------------- | ---------------------- | ---------- |
| `auth:signin`         | 30 / email             | 15 minutes |
| `auth:signup`         | 10 / email             | 1 hour     |
| `auth:password-reset` | 5 / email              | 15 minutes |
| `import:create`       | 20 / user              | 1 hour     |
| `attempt:start`       | 60 / user              | 1 hour     |
| `rating:save`         | 60 / user              | 1 hour     |
| `report:create`       | 20 / user              | 1 hour     |
| `telemetry:error`     | 60 / client IP+UA hash | 1 minute   |

AI generation has its own stronger per-user UTC-day quota in `generation/quota.ts` (default
5/day) and remains separate so refunds/resets stay predictable. `POST /api/import` returns
HTTP 429 with `Retry-After`; UI actions show friendly errors or redirect with
`?error=rate_limit`.

Housekeeping (optional; keeps the table small):

```sql
delete from public.rate_limits where window_start < now() - interval '2 days';
delete from public.telemetry_events where created_at < now() - interval '180 days';
```

To tune a limit, edit `RATE_LIMIT_RULES` and update its unit test expectations; deploy with the
change. These app limits complement, but do not replace, Vercel/Cloudflare platform limits or
Supabase Auth's own rate limits.

---

## 5. Analytics and error tracking

First-party, privacy-light telemetry lives in server-only `telemetry_events`
(`category`, `name`, `user_id`, `path`, `payload`, `created_at`). No third-party analytics or
ad tracking is added. RLS is enabled with no client policies; only server credentials
(Drizzle) insert events.

Instrumented funnel/action events:

- Auth: `signup_completed`, `signup_pending_confirmation`, `login_completed`,
  `password_reset_requested`, `password_updated`.
- Import: `import_started`, `import_ready`, `import_queued`, `import_failed`.
- Generation: `generation_started`, `generation_ready`, `generation_failed`,
  `generation_quota_blocked`.
- Publish/attempts: `test_published`, `attempt_started`, `attempt_submitted`.
- Community/moderation/abuse: `rating_saved`, `report_created`, `rate_limited`,
  `report_status_updated`, `test_takedown`.

Captured server errors (`category = 'error'`) include `import_failed`,
`import_upload_failed`, `ai_generation_failed`, `ai_generation_save_failed`,
`draft_save_failed`, `publish_failed`, `cron_parse_job_failed`, `cron_tick_failed`,
`password_reset_request_failed`, `password_update_failed` and client error-boundary reports
(`client_error` via `POST /api/telemetry/error`, rate-limited, sanitised message/digest/path
only).

`/dashboard/admin` shows the 7-day funnel counts, core totals and last 25 recent errors.
Payloads intentionally exclude document contents, answers, passwords and emails. Keep
payloads small/sanitised when adding events; captures are best-effort and never throw into
user flows. Vercel function logs remain the fallback for infrastructure-level failures.

---

## 6. PWA and offline attempt backup

- `apps/web/src/app/manifest.ts` serves `/manifest.webmanifest` with standalone display,
  start URL `/dashboard`, theme `#05080c` and icons under `/icons/`.
  Regenerate icons with `npm run icons:generate` if the brand mark changes.
- `public/sw.js` only intercepts top-level `GET` navigations on the same origin: network-first,
  falling back to cached `/offline.html`. It deliberately does **not** intercept API calls,
  server actions or RSC requests, so it cannot serve stale data or break mutations. It also
  does not call `clients.claim()` so a worker that installs mid-session cannot disrupt an
  in-flight Next.js client navigation; a reload/next navigation is controlled normally.
- `components/pwa-registration.tsx` registers the worker only in production (`NODE_ENV ===
"production"`); local dev is unaffected. The offline page explains that in-progress answers
  stay on the device and offers retry/home actions.
- `ExamRunner` hardening:
  - Answers are still backed up under the existing keys
    `examforge:attempt:<attemptId>` and `examforge:attempt:<attemptId>:marked`.
  - When the browser reports offline, saves are skipped, the banner/status shows offline
    device backup, and pending answers remain queued in memory.
  - On `online`, pending answers are retried; if the timer expired while offline, submission
    is attempted automatically.
  - On submit failure, the local backup is **kept** (previously it was cleared before the
    server call) and the user can retry. The backup is cleared only when the server action
    succeeds/redirects to results.
  - The submit confirmation dialog has `role="dialog"`, `aria-modal`, labelled/described
    content, initial focus on "Keep working", focus trapping, Escape to close, overlay click
    to close, and focus restoration.
- Verify offline behaviour in Chromium against a production build:
  `PLAYWRIGHT_PRODUCTION=1 npm run test:e2e -- e2e/hardening.spec.ts` (after `npm run build`).
  Note: offline backup is per-browser/per-attempt; it is not a substitute for reconnecting to
  submit, and service worker caching does not make authenticated pages available offline.

---

## 7. Accessibility pass

- Root layout renders a **Skip to main content** link as the first focusable control; every
  page shell has an `id="main-content"` main landmark (landing, auth, legal, discover,
  leaderboard, test pages, dashboard shell, exam runner, results/loading).
- The exam submit dialog now has proper dialog semantics, labelled title/description, focus
  trap, Escape handling and focus return. Other destructive actions use a native confirmation
  flow or the shared `ConfirmActionForm`.
- Focus-visible styles, dark/light CSS variables, contrast and `prefers-reduced-motion`
  handling from Phases 8–9 remain in place; the skip link disables its transition under
  reduced motion.
- Manual checklist before public launch:
  - Keyboard-only pass: skip link, nav, auth forms, exam answer controls, palette, submit
    dialog, admin actions; no focus traps outside open dialogs.
  - Screen-reader pass on landing, auth, attempt dialog and results; verify live-region status
    messages and that offline/error banners are announced.
  - Run Lighthouse/Axe on `/`, `/login`, `/discover`, `/t/<slug>`, `/dashboard`, `/dashboard/admin`
    in both themes; fix serious/critical findings.
  - Verify with `prefers-reduced-motion: reduce` that the landing showcase and effects remain
    readable and functional without relying on animation.
  - Review colour contrast for the new amber/red/emerald status pills and form errors.

---

## 8. CI and Playwright critical path

`.github/workflows/ci.yml` has two jobs:

1. **quality** — typecheck, lint, unit tests and production build.
2. **e2e** — installs Chromium, builds a production app (no Supabase secrets required), and
   runs Playwright against `npm run start` with `PLAYWRIGHT_PRODUCTION=1`.

Public tests in `e2e/landing.spec.ts`, `e2e/hardening.spec.ts` cover:
landing/phase UI, legal pages, recovery routes, manifest/icons/service worker/offline HTML,
skip link, health phase, sitemap/robots links, and (in production) service-worker offline
fallback. `e2e/phase2.spec.ts` is skipped automatically unless
`NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are present; run it with local
credentials and clean up probe data afterwards.

Useful local commands:

```bash
npm run test                # vitest (including rate-limit, redirect, admin allowlist)
npm run typecheck
npm run lint
npm run build
npm run test:e2e            # dev server; production-only SW test is skipped
PLAYWRIGHT_PRODUCTION=1 npm run test:e2e   # expects an existing/started production build
```

---

## 9. Load testing

`scripts/load-test.mjs` is a dependency-free public-route smoke test:

```bash
# Against local dev or a Vercel preview (recommended)
LOAD_TEST_URL=http://localhost:3000 npm run load:test

# Small preview run with custom settings
LOAD_TEST_URL=https://your-preview.vercel.app \
LOAD_TEST_CONCURRENCY=8 \
LOAD_TEST_DURATION_SECONDS=20 \
LOAD_TEST_MAX_P95_MS=2500 \
LOAD_TEST_MAX_ERROR_RATE=0.01 \
npm run load:test
```

Defaults: routes `/`, `/discover`, `/leaderboard`, `/api/health`; concurrency 5; duration
15 seconds; 10-second request timeout; failure if p95 > 2500 ms, error rate > 1% or HTTP 500
responses. It prints requests/sec, status histogram and latency percentiles and exits non-zero
on failure. It is a smoke test, not a full soak; watch Vercel Hobby/Supabase Free/Gemini quotas
and do not point aggressive settings at production. For authenticated flows, use the existing
`verify:*` scripts with temporary probe data and clean up.

---

## 10. Backup and restore runbook

### 10.1 What to protect

- Supabase Postgres (`public` app schema + Auth users/sessions if your database role can read
  `auth`; see limitations below).
- Supabase Storage buckets `question-papers` and `question-assets` (private PDFs/figures).
- Environment variables and secrets in Vercel/Cloudflare/Supabase (store in a password manager
  or secret vault; never commit `.env`).
- Code is in GitHub (`main`); CI must be green before deploy.

### 10.2 Backup

**Free tier:** Supabase Free does not provide long-term automated backups/PITR as a substitute
for your own exports; take a manual backup before risky changes and on a regular cadence
(recommended weekly plus before/after launch events).

1. **Database dump** (use a session-mode pooler port `5432` or direct connection with the right
   `pg_dump` major version; the transaction pooler `6543` is not suitable for `pg_dump`):
   ```bash
   pg_dump "$DATABASE_URL" \
     --format=custom --no-owner --no-privileges \
     --schema=public \
     --file="examforge-public-$(date +%F).dump"
   ```
   If your role can read the Auth schema, also take a full dump for a full-project recovery:
   ```bash
   pg_dump "$DATABASE_URL" \
     --format=custom --no-owner --no-privileges \
     --schema=public --schema=auth \
     --file="examforge-full-$(date +%F).dump"
   ```
   Validate the archive and record its size/checksum (`pg_restore --list file.dump | less`).
2. **Storage:** download objects from the `question-papers` and `question-assets` buckets (for
   example via Supabase Dashboard or CLI) or copy from the bucket to encrypted backup storage;
   record object paths. Storage objects are not inside `pg_dump`.
3. **Secrets/config:** export a list of required Vercel/Cloudflare env keys (not values in
   chat/issues); keep values in a password manager. Confirm `CRON_SECRET` and `ADMIN_EMAILS`.
4. **Documentation:** record the deployed commit SHA and schema migration head.

**Auth caveat:** `pg_dump --schema=public` does not include `auth.users`. Restoring public data
into a brand-new project requires matching Auth user ids first, or using Supabase's supported
project restore/backup facility for the Auth schema. Test this before relying on it; do not
assume a public-only dump can rebuild logins by itself.

### 10.3 Restore

1. **Declare incident/scope:** stop writes if data corruption is ongoing; preserve logs and the
   latest good backup. Rotate exposed keys first if compromise is suspected.
2. **Create/choose target Supabase project.** If restoring into an existing project, ensure it
   is empty or you have a fresh project ready.
3. **Apply schema:** from the repo with the target `DATABASE_URL`,
   `npm run db:migrate`, then `npm run db:setup` (idempotent RLS/triggers/storage/discovery).
   Or restore a full dump into an empty database when applicable:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-privileges \
     --dbname="$RESTORE_DATABASE_URL" examforge-full-YYYY-MM-DD.dump
   ```
   If restoring public-only data, recreate matching Auth users/ids or restore Auth via a
   supported backup before loading rows with foreign keys.
4. **Restore storage:** recreate private buckets `question-papers` and `question-assets` (the
   setup script ensures their definitions/RLS) and upload backup objects with the same paths.
   Re-run `npm run db:setup` if bucket/policy state is uncertain.
5. **Re-point services:** update Vercel Secrets/Config (`DATABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
   `NEXT_PUBLIC_APP_URL`, `CRON_SECRET`, `ADMIN_EMAILS`, `GEMINI_API_KEY`) and redeploy. Update
   the Cloudflare Worker `APP_URL` and `CRON_SECRET`, then confirm the `*/2 * * * *` schedule.
6. **Verify recovery:**
   - `/api/health` returns ok/phase 9; landing, discover, leaderboard and a known public test
     render.
   - Log in with a restored account (or create a fresh probe via Admin API if doing a partial
     beta restore), open `/dashboard`, confirm an attempt/test query works.
   - Import/parse queue: `POST /api/jobs/tick` returns `401` without bearer, and a queued job
     drains through the Worker (check logs).
   - Run the launch smoke checks in section 12 and delete any probe data.
7. **Post-incident:** document what was lost/restored, take a fresh backup, and schedule a
   restore drill (see below).

### 10.4 Restore drill (quarterly)

- Restore the latest backup into a disposable Supabase project or local Postgres with the
  schema/migrations applied.
- Apply RLS/setup SQL, upload a sample PDF/figure, create a throwaway user/test/attempt and
  confirm discover/test/leaderboard/import/cron paths work.
- Verify `pg_restore --list` succeeds, secrets rotation steps work, and the Worker can tick.
- Record elapsed time and any gaps; aim for beta RPO ≤ 24h (manual weekly cadence + pre-change
  backups) and RTO of a few hours. Before paying/launching public signup, revisit Supabase Pro
  daily backups/PITR as a trigger-based upgrade.

---

## 11. Rollback plan

- Vercel → Deployments → promote the previous known-good deployment; rollback env changes
  first if they caused the issue.
- Database migrations are additive (`0006` only adds `telemetry_events`); do not drop it
  casually if rolling back app code because older code ignores it. Avoid destructive schema
  rollbacks unless a backup is verified.
- If a cron/worker change causes failures, pause the Worker schedule or fix `APP_URL` /
  `CRON_SECRET`; queued jobs remain in `parse_jobs` for retries.
- If abuse/spam is active, add offending accounts/emails to Supabase block/deny settings or
  reduce rate-limit constants in code and redeploy; admin takedown can immediately archive
  reported tests.

---

## 12. Launch-day smoke checklist

- [ ] `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` pass locally/CI.
- [ ] `npm run db:migrate` applied through `0006`; `npm run db:setup` succeeds; RLS enabled on
      `telemetry_events`, `rate_limits`, `reports`.
- [ ] Vercel env includes `NEXT_PUBLIC_APP_URL` (no trailing slash), Supabase keys,
      `DATABASE_URL`, `GEMINI_API_KEY`, `CRON_SECRET`, `ADMIN_EMAILS`.
- [ ] Supabase custom SMTP/Resend configured; test reset email received and reset completed;
      expired link shows error; confirmation policy intentional.
- [ ] Admin user sees Admin & reports; non-admin gets 404; a probe report can be moved through
      review/dismiss and a probe test can be taken down (then clean up probe rows/tests).
- [ ] Cloudflare Worker `APP_URL`/secret match; logs show `Parse queue tick ok`; cron tick
      endpoint returns `401` without auth.
- [ ] Production smoke: health, landing Phase 9 UI, discover/leaderboard, privacy/terms/
      content-policy, manifest/SW/offline HTML, auth redirect, login/signup/logout, typed PDF
      import, scanned PDF async handoff, AI generation/publish/discovery.
- [ ] `npm run load:test` against a preview/local target meets thresholds (do not stress
      production quotas).
- [ ] Manual accessibility pass and both themes; reduced motion checked.
- [ ] Manual backup taken after launch and stored securely; restore runbook reviewed.
- [ ] Temporary probe users, tests, reports, parse jobs, storage objects, attempts and quota
      rows deleted/cleaned up.
