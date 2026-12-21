# ExamForge Roadmap

Living checklist. One phase at a time; each phase ends with a commit, a push, and a short demo note.

Legend: `[x]` done · `[~]` in progress · `[ ]` not started

---

## Phase 0 — Foundations

- [x] npm workspaces + Turborepo skeleton (`apps/web`, `packages/core`, `packages/db`, `packages/ui`)
- [x] Next.js 15 App Router, strict TypeScript, Tailwind CSS v4
- [x] Design system seed in `packages/ui` (Button, cn)
- [x] Scoring engine in `packages/core` with Vitest tests
- [x] Drizzle schema v0: profiles, tests, test_versions, sections, questions, attempts, answers, attempt_events, tags, test_tags, parse_jobs, leaderboard_entries, reports, rate_limits
- [x] Supabase client helpers (browser + server), lazy so builds work without credentials
- [x] `.env.example`, `.gitignore`, EditorConfig, Prettier
- [x] GitHub Actions CI: typecheck → lint → test → build
- [x] Landing page shell + `/api/health`
- [x] Playwright scaffold and landing smoke test
- [x] README + ROADMAP
- [x] Initial migration generated from the schema
- [x] Repository initialised and pushed

**Exit criteria:** CI green, app deploys, migrations generated, landing page live.

---

## Phase 1 — Auth & shell

- [x] Supabase project provisioned; env wired for Next.js and the Drizzle CLI
- [x] Migrations applied (14 tables)
- [x] RLS policies applied (21) plus `profiles → auth.users` FK and signup trigger
- [x] Email/password signup + login through server actions (`useActionState`)
- [x] Profile auto-created on signup; verified create + cascade delete
- [x] Protected `/dashboard` shell with sidebar, stats and setup checklist
- [x] Sign-out and session-cookie refresh middleware
- [x] Unit tests for input validation
- [x] Playwright: auth pages render, anonymous `/dashboard` redirects to login
- [x] `verify:auth` (API + DB) and `verify:login` (real browser) checks
- [ ] Google OAuth (deferred to pre-launch, Phase 9)

**Exit:** a new user signs up, logs in, sees their dashboard, can sign out, and cannot reach protected routes anonymously.

---

## Phase 2 — Vertical slice (M1)

- [x] Manual test builder (create test, add/edit/duplicate/delete questions, answer key, settings)
- [x] Publish flow → immutable `test_version` with versioned settings
- [x] One editable draft per test; editing a published test clones the live version
- [x] PDF upload to Supabase Storage (15 MB, `%PDF-` signature check, SHA-256 hash dedupe)
- [x] Server-side text extraction with `unpdf` + text-layer detection (scanned PDFs rejected clearly)
- [x] Heuristic segmentation: numbered questions, option labels, answer-key section, marks, duration
- [x] Gemini Flash structuring with Zod validation and heuristic fallback
- [x] Parse job progress + error persistence; import page lists recent jobs and failures
- [~] Review Studio: question cards, confidence/source-page badges, add/remove/edit, answer key fixes
- [ ] Review Studio extras: PDF page thumbnails, merge/split question, diagram flag/crop
- [x] Timed attempt runner: countdown, question palette, autosave, localStorage backup, resume, auto-submit
- [x] Server-authoritative deadline checks on start, autosave and submit
- [x] Scoring + results page with section/difficulty breakdown and answer review (reveal settings respected)
- [x] Unit tests: scoring edge cases, parser heuristics, editor validation, answer normalisation
- [x] E2E: create → publish → attempt → score (`e2e/phase2.spec.ts`)
- [x] `verify:import` browser script: typed PDF → import API → Gemini/heuristic → Review Studio
- [x] Two-column PDF reading order (delivered in Phase 7)
- [x] Gemini retry with backoff (transient retries; inline budget handoff delivered in Phase 7.5)

**Exit:** a real 20-question typed paper goes PDF → score in under 5 minutes with ≤ 10% manual fixes; reload mid-exam resumes exactly; private data isolated.

**Phase 2 demo note:** manual flow, typed-PDF import, publish, timed attempt, autosave/resume, results review and score breakdown all pass browser verification. Two-column layouts, pages with diagrams and scanned papers still need manual review or later ingestion work.

**Phase 3 demo note:** fill-in-the-blank import, inline answers, section timers, integrity signals, topic/type breakdowns and loading states are covered by unit tests and the import/browser verification scripts. When Gemini returns a transient 503, the heuristic parser still produces a reviewable draft.

---

## Phase 3 — Exam engine hardening

- [x] All MVP question types end-to-end (single, multi, true/false, numeric, short answer)
- [x] Section-wise timing and marks
- [~] Negative marking per question (section-level override later)
- [x] Shuffle questions/options with stable server-side order
- [x] Attempts-allowed policy and resume rules
- [x] Answer review UI with explanations
- [x] Result breakdown by section, topic, difficulty and question type
- [x] Integrity event capture (tab hidden, focus loss, paste, copy) + owner view
- [x] Server deadline and section-window enforcement tests

**Exit:** every exam setting behaves as documented; deadlines cannot be bypassed client-side.

**Phase 3 notes:** section timers activate only when every used section has a duration; the overall test duration caps the final window. Otherwise the attempt keeps one overall timer. Section-level negative-mark overrides remain deferred. Fill-in-the-blank PDFs with inline `Answer:`/`Ans:` lines are imported as short-answer or numeric questions, and Gemini is attempted even when the heuristic finds no numbered questions.

---

## Phase 4 — History & improvement (M2)

- [x] Attempt history list with filters (test, status, sort)
- [x] Compare current vs previous vs best attempt
- [x] Improvement/regression deltas (score, accuracy, time)
- [x] Per-topic deltas and weak-topic detection
- [x] Trend charts (dependency-free SVG)
- [x] Tests for delta calculations
- [x] Submit lock hardening: freeze timer, disable controls, flush pending autosave
- [x] Fast submit: bulk answer-grade update in one SQL statement
- [x] JEE-style review controls (Mark for Review, Mark for Review & Next, Save & Next, Clear Response, palette statuses)

**Exit:** "You improved +12 marks vs your last attempt; weakest topic: Organic Chemistry."

**Phase 4 demo note:** attempt history filters by test, status and sort with a score trend chart; results compare the current attempt with the previous and personal-best attempts across score, percentage, accuracy and time; per-topic deltas and weak topics are shown, and retakes update the trend. Submitting now locks the timer and controls immediately, flushes pending autosave answers, and grades all answer rows in one bulk query.

**Deferred ingestion note:** embedded PDF images (diagrams, figures, charts, logos) and tables are intentionally not parsed in the text-layer pipeline. They are tracked as a separate Phase 7 ingestion workstream below so parser fixes for typed text do not get mixed with asset and table extraction. The upload screen and README state this limitation explicitly.

---

## Phase 5 — Public library & leaderboards

- [x] Visibility: private / unlisted / public
- [x] Slug generation, share links, OpenGraph images
- [x] Public test detail page (stats, author, tags, leaderboard teaser)
- [x] Full-text search (`tsvector`) + trigram typo tolerance
- [x] Filters: exam type, subject, difficulty, duration, language, tags, question count
- [x] Sort + pagination + URL-synced state
- [x] SEO metadata, sitemap, robots rules
- [x] Report button and content-rights attestation
- [x] Per-test leaderboard: best attempt per user, duration tiebreak
- [x] Global top scorers (XP from percentiles, min 3 public tests)
- [x] Denormalised leaderboard updates on grading plus a backfill for older attempts
- [x] Tests for discovery filters and the public publish/search/leaderboard E2E path

**Exit:** "class 12 physics" + filters returns correct, shareable results; graded attempts appear on per-test and global boards.

**Phase 5 demo note:** `/discover` searches public tests with full-text and trigram matching, keeps filters in the URL, and paginates. Public test pages show author, tags, community stats, a top-five leaderboard teaser, copy-link, dynamic OpenGraph images, SEO metadata, sitemap and robots rules. Unlisted/public tests require rights attestation; signed-in users can report content. Grading upserts the best entry in `leaderboard_entries` in the same transaction, and a SQL backfill covers earlier attempts. Unit tests cover discovery filters; E2E covers public publishing, search, the share page and leaderboard updates after retakes.

---

## Phase 5.5 — Advanced analytics

- [x] Pure section/difficulty/topic aggregation with per-question answer time
- [x] Grouped score/accuracy/time-share bar charts
- [x] Time-distribution donut charts by section and difficulty
- [x] Accuracy-versus-score bubble plot for strong/weak section signals
- [x] Strongest/weakest section and topic detection
- [x] Filtered profile analytics (`/dashboard/analytics`) by test and time range
- [x] Favourite section/topic and most-attempted test insights
- [x] Weekday × four-hour practice activity heatmap
- [x] Topic × difficulty performance heatmap
- [x] Profile score trend and summary KPIs
- [x] Unit tests for advanced aggregation, empty profiles and analytics filters
- [x] E2E assertions for results charts and profile analytics filters

**Exit:** results and the profile explain where marks and time went, which sections/topics are strong or weak, and when the student practises.

**Phase 5.5 demo note:** every results page now includes grouped section and difficulty bars, time donuts, an accuracy-vs-score plot and strongest/weakest section cards. `/dashboard/analytics` adds summary metrics, favourite section/topic, most-attempted test, difficulty and topic heatmaps, a weekday/time activity heatmap and a score trend, with test and 30/90/365/all-time filters. Analytics re-grade the latest 200 immutable snapshots through pure functions in `packages/core`, so the profile and results views cannot drift. Charts are dependency-free server-rendered SVG/CSS.

---

## Phase 6 - Recommendations & board polish

- [x] Version-scoped leaderboards
- [x] Tests: ties, retakes, deleted tests
- [x] Similar-test recommendations (tag overlap + popularity decay)
- [x] Recommendation row on results and test pages
- [x] Popularity and rating signals

**Exit:** recommendations are relevant and fast; version-scoped boards are correct under ties and retakes. Global XP across public tests already ships in Phase 5.

**Phase 6 demo note:** each published test version now has its own leaderboard, with a version selector on `/t/[slug]/leaderboard` and links from results and test pages to the relevant version. Exact ties share a rank, faster times break percentage ties, retakes replace the best only when better, and deleted tests are excluded. Signed-in non-owners can rate tests from 1 to 5; rating averages appear on public cards, test pages and recommendation cards. Results and public test pages show similar public tests scored by pure functions in `packages/core` using tag overlap, subject/exam context, time-decayed popularity, freshness and Bayesian-smoothed ratings. Unit tests cover ranking and recommendation rules; E2E covers recommendations, ratings and a second-version board after publishing v2.

---

## Phase 7 — Robust ingestion

- [x] Scanned PDF detection → optional OCRmyPDF + Tesseract adapter with Gemini vision fallback
- [x] Handwriting and mixed-page transcription via Gemini multimodal vision
- [x] Two-column reading order from page-space text coordinates
- [x] Table detection and pipe-delimited structured extraction workstream
- [x] Embedded image/diagram extraction, question references and private `question-assets` storage with signed URLs
- [x] Answer-key detection improvements (tables, option labels, compact and mixed keys) + missing-key review flow
- [x] Second-model verification pass (warnings and confidence reduction, never overwrites answers)
- [x] Confidence scoring + server-enforced publish gate (`0.65`) with edit/confirm clearing
- [x] Automatic embedded-figure asset extraction and storage (page-region crop of vector/scanned diagrams deferred)
- [x] Golden corpus (36 PDFs / 120 questions) + committed eval metrics report
- [x] Durable `parse_jobs` DB queue + retries/stale leases + `/api/jobs/tick` authenticated worker and free cron example

**Exit:** ≥ 90% answer-key accuracy on typed, ≥ 75% on handwritten; edit rate tracked per release.

**Phase 7 demo note:** typed, scanned, handwritten and mixed PDFs run through `unpdf` coordinate extraction, two-column reflow, table preservation, embedded figure asset extraction and optional OCR/Gemini vision. Vision output gets a second-model verification pass; disagreements never overwrite answers but lower confidence below the `0.65` gate and appear as warnings. Review Studio shows import summary badges, missing-answer/low-confidence checklists, "Mark reviewed" confirmations and figure previews, and the publish action rejects low-confidence drafts until reviewed. `parse_jobs` now tracks attempts, leases, retry scheduling and metrics; `POST /api/jobs/tick` (or `npm run worker:tick` / `scripts/cloudflare-cron-worker.mjs`) drains retries while the upload route still returns synchronously. The golden corpus generated by `scripts/golden-corpus.ts` is evaluated by `npm run eval:golden`; see `docs/ingestion-eval-report.md` for the full per-case results (latest run: 36 PDFs, 120 expected questions, 100% recall/precision, 100% answer-key accuracy, 6/6 two-column layouts, 5/5 table papers, 4/4 diagram assets, 6/6 vision verifier runs, and missing-key review flags surfaced correctly).

---

## Phase 7.5 - Ingestion latency & reliability

- [x] Record stage timings in `parse_jobs.metrics` (`downloadMs`, `extractionMs`, `ocrMs`, `structuringMs`, `verificationMs`, `assetsMs`, `draftMs`, `totalMs`)
- [x] Keep fast text-layer imports synchronous inside a bounded inline time budget; hand scanned/handwritten or over-budget imports to the durable queue with an immediate HTTP 202 job id
- [x] Poll `GET /api/import/[jobId]` from the upload UI with queued/processing/retrying progress states and automatic Review Studio navigation
- [x] Tune Gemini latency: single structuring call for typed imports, vision-only verification with bounded model/total timeouts, transient retry cutoffs and explicit fallback/skip warnings
- [x] Improve timeout recovery: configurable stale-lease timeout, preserved draft `testId` across retries, and owner/attempt accounting for deferred handoffs
- [x] Tests and verification: handoff budget unit tests, timing assertions in `verify:import`, and `verify:async-import` coverage for vision and inline-budget queue handoff

**Phase 7.5 demo note:** a typed PDF still opens Review Studio directly with the synchronous response; a scanned/handwritten PDF (or a typed import that reaches `IMPORT_INLINE_BUDGET_MS`) returns a queued job id, the upload screen shows live stage/progress/retrying state, and the worker tick processes it while the UI automatically opens Review Studio when ready. `parse_jobs.metrics.timingsMs` records each stage for both inline and background paths, and vision verification no longer blocks the queue worker indefinitely.

---

## Phase 8 - AI test generation

- [x] Topic -> test generation (questions, options, key, explanations)
- [x] Difficulty and duration targeting
- [x] Same Review Studio approval flow
- [x] Clear "AI-generated" labelling
- [x] Per-user generation quotas

**Exit:** "Generate 20 MCQs on photosynthesis, 30 minutes" produces a publishable test.

**Phase 8 demo note:** `/dashboard/generate` accepts one or more topics, optional subject/exam level, 5-30 questions, 5-300 minutes, difficulty/style and extra guidance. The server action reserves one slot in a per-user UTC-day quota (default 5) in `rate_limits`, makes one bounded structured-output Gemini request with a quick transient retry, strictly validates the response and refunds the slot on failure. A successful draft is saved privately with `ai_generated` and `ai_generation_meta`, opens Review Studio automatically with an AI-generated notice and target badges, and publishes through the existing review gate. The AI-generated label and public disclosure persist across owned pages, public test pages, discovery cards and recommendations. `verify:generate` covers the full path, quota consumption and exhausted-quota lockout; unit tests cover generation schema/normalisation and quota policy (UTC-day keys, limits and reset).

---

## Phase 9 — Launch hardening (complete; external setup/sign-off remaining)

Production Phase 9 deployment verified (`/api/health` phase `9`); app-side hardening is implemented and live. External account-holder actions (SMTP/Resend, `ADMIN_EMAILS`, backup/restore drill) and beta feedback remain.

- [x] Production deployment: Vercel Hobby + Supabase Free + Cloudflare Worker cron, env/auth URL configuration
- [x] Production smoke verification: auth, dashboard, typed/scanned import, cron queue drain, AI generation, publish, discovery, leaderboards, SEO metadata
- [x] Email/password auth hardening: safe redirects, forgot-password and reset-password flows, reset callback handling, auth rate limits, non-enumerating messages
- [ ] Production SMTP/Resend delivery + email-confirmation policy (account-holder setup; runbook documented)
- [x] Full Playwright critical path in CI (production build + public hardening specs; authenticated Phase 2 spec gated on credentials)
- [x] Load test script and smoke thresholds for public pages/health (`npm run load:test`)
- [x] Rate limits on imports/uploads, auth, reports, ratings, attempts, draft save/publish, generation and client telemetry
- [x] Moderation/report workflow + admin takedown (`ADMIN_EMAILS` allowlist, `/dashboard/admin`)
- [x] Accessibility pass: skip link/main landmarks, accessible submit dialog focus trap/Escape, reduced-motion/contrast preservation, manual checklist in runbook
- [x] PWA manifest/icons/service worker/offline shell + offline attempt backup/retry
- [x] Analytics funnel + error tracking (`telemetry_events`, admin funnel/errors, client error boundary)
- [x] Privacy notice + terms + content-rights/takedown policy pages
- [x] Backup/restore runbook (with Free-tier/Auth caveats and restore drill)
- [x] Production deploy of Phase 9 hardening (`27985b6`): production `/api/health` phase 9, Phase 9 landing/dashboard, legal/PWA/auth smoke and cron-tick auth verified
- [x] Tagged `v0.9.0-beta.1` with release notes, changelog and PolyForm Noncommercial license
- [ ] Resend SMTP production delivery, production `ADMIN_EMAILS`, fresh backup + restore drill and private-beta sign-off

**Exit:** public beta checklist signed off.

**Phase 9 demo note:** `/forgot-password` and `/reset-password` complete safe recovery flows; `/privacy`, `/terms` and `/content-policy` describe AI processing, rights and takedowns; reported tests enter `/dashboard/admin` where allowlisted admins can start review, dismiss/resolve or take down (soft-delete/archive + resolve reports) with telemetry audit events; public routes are throttled via Postgres fixed windows; `telemetry_events` powers a 7-day funnel/error view; PWA manifest/SW/offline shell and `ExamRunner` offline backup preserve answers until submit succeeds; Playwright CI + load smoke + runbook cover the launch path. Remaining launch actions are external SMTP/allowlist configuration, a backup/restore drill and private-beta sign-off.

**Deployment note (2026-12-20):** Phase 9 is live at <https://exam-forge-swart.vercel.app> (`/api/health` reports phase `9`; code commit `27985b6`). Earlier production checks confirmed auth/dashboard, theme persistence, typed and scanned PDF imports, Cloudflare cron processing a queued scanned job in ~50 s, AI generation/publish/discovery, and metadata/robots/sitemap. Phase 9 production checks confirmed landing/dashboard Phase 9 UI, legal pages, password-recovery routes, manifest/SW/offline shell, login/signup smoke and unauth cron-tick `401`. See `docs/launch-runbook.md` for remaining account-holder setup and the launch checklist.

---

## Post-launch ideas (trigger-based)

Deferred until usage or feedback justifies the operational surface; details and rationale are in README section 21.

- [ ] Storage scaling: Supabase Pro first, then dedicated object storage (R2/S3-compatible) behind the signed-URL layer if volume/egress/cost requires
- [ ] Semantic test similarity: `pgvector` on Supabase first, embedding test profiles (title/subject/tags/topics/sections/question stems) rather than raw PDFs; hybrid ranking; dedicated vector DB only at scale
- [ ] Email confirmation, MFA and Google OAuth as users ask (password reset flows and SMTP setup runbook already shipped in Phase 9)
- [ ] Advisory strict exam mode: fullscreen/focus/clipboard signals, server-side events, consent and integrity summary; no webcam/biometrics/lockdown browser or auto-bans
- [ ] Remaining hardening: CSP/security headers, account export/delete, secret-rotation drills, dependency scanning, automated telemetry alerts/retention and moderation notice/appeal follow-ups
