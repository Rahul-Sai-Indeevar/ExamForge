# ExamForge

**Turn any question-paper PDF into a timed, auto-scored mock test.**

Upload a PDF of questions and answers or describe a topic → review the questions → publish a timed exam → attempt it anytime → get an automatic score with a full marks breakdown → retake it and see how much you improved → share it publicly, climb the leaderboard, and discover similar tests.

> Status: **Phase 9 complete · production deployment verified** at <https://exam-forge-swart.vercel.app> · Next: **account-holder SMTP/Resend + `ADMIN_EMAILS` configuration, backup/restore drill, private-beta feedback**
>
> **Live deployment:** Vercel is serving Phase 9 (`/api/health` reports phase `9`) with Supabase Postgres/Auth/Storage, migration `0006`/RLS, and the Cloudflare Worker cron. Production checks pass for the landing/dashboard Phase 9 UI, `/privacy` `/terms` `/content-policy`, password-recovery routes, manifest/service worker/offline shell, login/signup/sign-out smoke, and cron-tick auth. Phase 9 app hardening includes password recovery flows, legal/content-policy pages, broader rate limits, moderation queue, privacy-light telemetry, PWA/offline attempt backup, accessibility pass, CI Playwright critical path, load smoke and backup/restore runbook. Real password-reset/confirmation email delivery still requires configuring Resend SMTP in Supabase; `ADMIN_EMAILS` is also still an account-holder Vercel secret. See [section 21](#21-next-steps-and-post-launch-ideas) and [docs/launch-runbook.md](docs/launch-runbook.md).
>
> Working today: manual test builder, typed/scanned/handwritten PDF import (Gemini structuring and vision, optional OCRmyPDF + Tesseract adapter, heuristic fallback), two-column reading-order reflow, table and embedded-diagram extraction, improved answer-key and missing-key review flow, second-model verification, confidence gating before publish, durable parse-job queue with bounded inline import time budget, automatic async import handoff/status polling and authenticated worker tick, topic-to-test AI generation with difficulty/duration targets and per-user daily quotas, explicit AI-generated labelling and review, Review Studio, immutable publish, timed attempts with autosave/resume and offline answer backup, section timers and JEE-style review controls, advisory integrity signals, instant scoring, answer review, filtered attempt history, previous/best comparisons, weak-topic detection, score trend charts, section/difficulty/topic bar charts, time donuts, strong/weak section plots, profile analytics with filters and activity heatmaps, public/unlisted/private tests, full-text search with typo tolerance, URL-synced filters, share pages with OpenGraph metadata, sitemap/robots, content-rights attestation, reporting and moderation/takedown, community ratings, version-scoped per-test plus global leaderboards, similar-test recommendations, password recovery, privacy/terms/content-policy pages, privacy-light telemetry, PWA install/offline shell, and rate limits.

---

## Table of contents

1. [Why this exists](#1-why-this-exists)
2. [Product scope](#2-product-scope)
3. [How it works](#3-how-it-works)
4. [Architecture](#4-architecture)
5. [Free-tier strategy](#5-free-tier-strategy)
6. [Data model](#6-data-model)
7. [Ingestion pipeline](#7-ingestion-pipeline)
8. [Exam engine rules](#8-exam-engine-rules)
9. [Scoring and analytics](#9-scoring-and-analytics)
10. [Community: search, leaderboards, recommendations](#10-community-search-leaderboards-recommendations)
11. [Roadmap](#11-roadmap)
12. [Repository layout](#12-repository-layout)
13. [Local development](#13-local-development)
14. [Environment variables](#14-environment-variables)
15. [Database workflow](#15-database-workflow)
16. [Quality gates](#16-quality-gates)
17. [Security, integrity and privacy](#17-security-integrity-and-privacy)
18. [Decisions log](#18-decisions-log)
19. [Assumptions](#19-assumptions)
20. [Non-goals for v1](#20-non-goals-for-v1)
21. [Next steps and post-launch ideas](#21-next-steps-and-post-launch-ideas)
22. [License](#22-license)

---

## 1. Why this exists

Students already have question papers. What they don't have is a fast way to turn those papers into realistic, timed practice with feedback. Today the workflow is manual: print it, set a timer on your phone, mark answers yourself, and guess whether you improved.

ExamForge compresses that into minutes:

- **Ingest** a paper (PDF) into structured questions, options, answer keys and explanations.
- **Attempt** it under a real countdown with autosave and resume.
- **Understand** the result: marks by section, topic and difficulty, accuracy, speed, negative marks.
- **Improve** by comparing every retake against your previous attempts.
- **Share** a test publicly so anyone can attempt it, and compete on leaderboards.
- **Discover** other tests by exam type, subject, difficulty, duration and tags.

The three layers of the product have very different risk profiles:

| Layer          | What it is                                                        | Difficulty              |
| -------------- | ----------------------------------------------------------------- | ----------------------- |
| **Ingestion**  | PDF (typed, scanned, handwritten) → questions + options + answer key | **High** — the moat      |
| **Exam engine**| Server-authoritative timer, autosave, scoring, breakdown          | **Medium** — correctness-critical |
| **Community**  | Public tests, search, filters, leaderboards, recommendations       | **Low** — mostly CRUD and ranking |

**The bet:** everything else is standard SaaS, so the plan protects the risky part. The MVP ships a manual question editor and a typed-PDF import path first, then hardens ingestion against a measurable eval corpus (Phase 7). A perfect parser is never assumed; a human review step is always present.

---

## 2. Product scope

### Delivered (Phases 0–9)

- Email/password sign-in (Google OAuth before public launch).
- Create a test manually, import a PDF (typed, scanned, handwritten or mixed) **or** generate one from a topic list with Gemini.
- Two-column reading order, table-row preservation, embedded figure extraction into private storage, and optional OCRmyPDF + Tesseract OCR before vision fallback.
- Second-model verification for vision imports, missing-answer review checklist, low-confidence publish gate and an authenticated DB-backed parse queue for retries.
- Bounded inline time budget: fast text-layer PDFs open Review Studio immediately; scanned/handwritten or over-budget imports return a queued job id, show live progress/retry states and open Review Studio automatically when the worker finishes.
- AI test generation at `/dashboard/generate`: topic list, question count, duration, difficulty and style produce a structured draft (questions, options, answer keys, explanations) that enters the same Review Studio approval flow.
- Per-user daily AI generation quotas (atomic reservation with refund on failure) and an explicit AI-generated label on drafts, detail pages, public pages, discovery cards and recommendations.
- Review and fix parsed or generated questions before publishing.
- Timed attempts: countdown, autosave, resume after reload, server-enforced deadline.
- Auto-scoring with negative marking, marks split by section / topic / difficulty / question type.
- Attempt history, retake comparison, improvement and regression deltas, weak-topic detection.
- Advanced results analytics: section/difficulty/topic bars, score-versus-accuracy plots, time-distribution donuts and strong/weak section signals.
- Profile analytics at `/dashboard/analytics`: aggregate filters, favourite section/topic and most-attempted test, difficulty and topic heatmaps, weekday/time activity heatmap and score trend.
- Private, unlisted and public visibility with shareable slugs, SEO metadata, OpenGraph images, sitemap and robots rules.
- Search (Postgres full-text + trigram) and filters: exam type, subject, difficulty, duration, language, tags and question count, with sort, pagination and URL-synced state.
- Version-scoped per-test leaderboards (best attempt per user per version, shorter time as tiebreak, shared exact ties) and a global board (XP from percentile points across each student's best result per public test, minimum three public tests).
- Similar-test recommendations using tag/subject/exam overlap, time-decayed popularity, freshness and Bayesian-smoothed ratings, shown on results and public test pages.
- Signed-in 1–5 community ratings and popularity signals on public cards, test pages and recommendation cards.
- Report flow, moderation queue (`/dashboard/admin`), report triage and takedown actions, and a required content-rights attestation for unlisted and public tests.
- Password recovery (`/forgot-password`, `/auth/callback`, `/reset-password`), privacy policy, terms and content-policy/takedown pages, broader rate limits, first-party telemetry/error capture, PWA manifest/service worker/offline shell and offline attempt backup, accessible skip link and submit dialog.

### v1.0 (Phase 9)

- Launch hardening: password recovery flow (production email delivery requires SMTP), legal/content-rights pages, broader rate limits, moderation/takedown workflow, analytics/error tracking, PWA/offline attempt backup, CI Playwright critical path, lightweight load test and accessibility pass.
- Post-launch: page-region cropping of vector/scanned diagrams on top of the embedded-figure asset extraction already shipped in Phase 7.

### Explicitly out of scope for v1

- Live proctoring, webcam monitoring, identity verification.
- Native mobile apps (the web app is a PWA first).
- Payments/subscriptions (until there is traction).
- Non-English UI (the ingestion pipeline itself tolerates other languages).

---

## 3. How it works

```
┌─────────────┐   ┌──────────────┐   ┌───────────────┐   ┌──────────────┐   ┌──────────────┐
│ Upload PDF  │ → │ Parse + AI   │ → │ Review Studio │ → │ Timed attempt│ → │ Score +      │
│             │   │ structuring  │   │ (human fixes) │   │ (autosaved)  │   │ breakdown    │
└─────────────┘   └──────────────┘   └───────────────┘   └──────────────┘   └──────────────┘
                                                                                    │
                                              ┌─────────────────────────────────────┘
                                              ▼
                              ┌───────────────────────────────┐
                              │ Retake → compare with previous │
                              │ Publish → leaderboard + search │
                              │ Discover → public tests        │
                              └───────────────────────────────┘
```

**A user's first five minutes:** sign up → upload a paper or describe a topic to generate → see questions with badges and AI disclosure where applicable → fix two answers → publish → start the timer.

### AI test generation flow

`/dashboard/generate` collects a topic/chapter list, optional subject/exam level, question count (`5–30`), duration (`5–300` minutes), difficulty (`easy`, `medium`, `hard` or `mixed`), style (`mcq` or `mixed` types) and optional guidance. The server action:

1. Validates the request with the shared Zod schema (`lib/generation/schema.ts`).
2. Reserves one slot in the per-user UTC-day quota (default 5/day) atomically in `rate_limits` before spending Gemini quota.
3. Makes one structured-output Gemini request using a response JSON schema, bounded by a configurable timeout (default 45 s, clamped 5–55 s) with one quick retry for transient capacity errors.
4. Validates and normalises the response strictly: exact question count, four options for choice questions, resolvable answer keys, numeric answers, fixed true/false options, non-empty explanations, bounded lengths and one mark per question. Invalid or failed generations refund the daily slot and return a friendly error.
5. Saves a private `review` draft with `ai_generated = true` and `ai_generation_meta` (provider, model, topics, requested difficulty/style/count/duration and timestamp), then opens Review Studio automatically.

Generated questions have `confidence = null` and no source-page field, so the OCR confidence gate does not apply; the human review flow is still mandatory before publish. The `AI-generated` label and public-page disclosure are persisted on the test row (`tests.ai_generated`), not UI-only state, and remain visible after publishing and on discovery/recommendation cards.

---

## 4. Architecture

```
Browser ── Next.js 15 App Router on Vercel (Hobby)
   │
   ├─ Supabase Auth (email + password; Google deferred)
   ├─ Supabase Postgres + RLS ── tests, versions, questions, attempts, answers,
   │                              parse_jobs, leaderboard_entries
   ├─ Supabase Storage ────────── original PDFs in `question-papers`,
   │                              extracted figures in private `question-assets`
   │
   └─ POST /api/import
         parse_jobs queue row (attempts, lease, retry schedule, stage timings)
         → fast inline path within bounded IMPORT_INLINE_BUDGET_MS
            ├─ scanned/handwritten or budget exhausted → HTTP 202 jobId
            │    → upload UI polls GET /api/import/[jobId]
            └─ typed text-layer finishes inline → draft test → Review Studio
         background worker pipeline:
         → unpdf text items + page inspection + embedded images
         → two-column reflow + table detection
         → optional OCRmyPDF/Tesseract, else Gemini vision for scanned pages
         → heuristics + Gemini structured JSON (zod-validated)
         → bounded second-model verification + confidence gate warnings
         → draft test → Review Studio → publish immutable TestVersion

Free cron worker: Cloudflare Worker / external cron → POST /api/jobs/tick
                 → retries queued/failed jobs and stale leases

AI generation: /dashboard/generate → validate input
               → reserve daily quota in rate_limits (refund on failure)
               → Gemini structured JSON → normalise + validate
               → private review draft (ai_generated label + metadata) → Review Studio
```

### Stack

| Concern            | Choice                                                        | Why |
| ------------------ | ------------------------------------------------------------- | --- |
| Web framework      | Next.js 15 (App Router, TypeScript, strict)                   | One codebase for UI, API routes and SEO pages |
| Styling            | Tailwind CSS v4 + shadcn-style components                     | Fast, consistent, no runtime CSS |
| Database           | Postgres (Supabase free tier) + Drizzle ORM                   | SQL control for leaderboards and full-text search |
| Auth               | Supabase Auth (email/password + Google)                       | Zero-ops, integrates with RLS |
| File storage       | Supabase Storage with signed URLs                             | Private by default, cheap |
| PDF text/layout    | `unpdf` (`inspectPages`, `extractTextItems`, `extractImages`, `renderPageAsImage`) + `@napi-rs/canvas` | Coordinates, layout reflow, embedded figures and page rendering in one JS stack |
| AI structuring     | Google Gemini Flash **free tier** (`GEMINI_MODEL` / `GEMINI_VERIFY_MODEL` / `GEMINI_GENERATION_MODEL`) | Structured JSON plus multimodal vision transcription, second-model verification and topic-to-test generation; one key is shared during testing, with task-specific provider routing planned for production |
| OCR (optional)     | OCRmyPDF + Tesseract sidecar when `OCRMYPDF_BIN` is set        | Self-hosted offline OCR path; serverless deployments fall back to Gemini vision |
| Validation         | Zod                                                           | The AI output is untrusted input |
| Background work    | DB-backed `parse_jobs` queue + inline fast path + `/api/jobs/tick` | Keeps the sync import response while supporting retries, leases and free cron workers |
| Cache / rate limit | Postgres tables (Upstash Redis later)                         | Stay inside free tiers |
| Monorepo           | npm workspaces + Turborepo                                    | Shared types, scoring and DB schema across app packages |
| Tests              | Vitest (unit) + Playwright (e2e)                              | |
| Deploy             | Vercel Hobby + Supabase Free                                  | $0 until traction |

**Auth flow:** `/signup` and `/login` submit to server actions that call Supabase Auth; the session cookie is refreshed in middleware for `/dashboard`, `/attempts` and auth routes only; `/dashboard` is server-rendered and loads the profile and stats through Drizzle; sign-out is a server action. Unauthenticated protected requests are redirected to `/login?next=…`, and logged-in users visiting an auth page are sent to the dashboard.

### Repository shape (v0)

```
apps/web        Next.js app (UI, server actions, API routes)
packages/core   Shared types, zod schemas, scoring engine, grading rules
packages/db     Drizzle schema, migrations, DB client
packages/ui     Shared presentational components
e2e             Playwright specs
scripts         env/DB/auth/import verification, golden-corpus generator, eval and worker scripts
eval/golden-corpus  Generated golden PDFs (fixtures are regenerated on each run)
docs            Generated ingestion eval report and project notes
packages/db/sql Hand-written SQL that Drizzle can't express (RLS policies, storage)
```

Packages are consumed as TypeScript source (`transpilePackages` in Next), so there is no build step for `core`/`db`/`ui` yet. That keeps the feedback loop fast; a `tsup` build can be added when packages are published or consumed outside Next.

---

## 5. Free-tier strategy

The project runs at **$0/month** until it proves useful. Every paid dependency has a documented trigger.

| Limit | Reality | Mitigation in this repo |
| ----- | ------- | ----------------------- |
| Supabase free: 500 MB DB, 1 GB storage, project pauses after ~7 days idle | Storage is the first wall | Store extracted JSON, not page images; original PDFs in `question-papers` and compressed figure assets in private `question-assets`; 15 MB upload cap; hash-based dedupe |
| Vercel Hobby: non-commercial, limited cron | Functions cap at 60 s; cron is not reliable for jobs | Fast text-layer imports run inline within a bounded time budget; scans/handwriting or near-budget work returns HTTP 202 and is drained by `POST /api/jobs/tick` via external free cron |
| Gemini free tier: RPM/RPD limits, inputs may be used to improve Google products | Rate limits and privacy | One structuring call plus a bounded verification pass for vision papers, transient retries, deterministic heuristic fallback, explicit disclosure in upload/generation UI, and an atomic per-user daily generation quota (default 5) with refund on failure; one Gemini key is shared by parsing and generation during testing |
| No Redis | Rate limiting needs state | Postgres `rate_limits` table (used for the AI generation daily quota); Upstash free tier if needed for higher-volume limits |
| Supabase default SMTP: ~2 emails/hour | Signup verification stalls | Email + password with confirmation off during beta; Resend (free 100/day) before public launch |
| No managed job runner (Trigger.dev is paid beyond free) | Long OCR runs can time out | DB-backed queue with attempt limits, lease expiry and `/api/jobs/tick`; optional Cloudflare Worker cron (`scripts/cloudflare-cron-worker.mjs`) or `npm run worker:tick` |

**Upgrade triggers**

- DB > 400 MB or storage > 800 MB, or Supabase's ~7-day idle pause becomes a beta concern → Supabase Pro first (keeps Postgres, Auth and Storage together with minimum migration work).
- Object storage volume, egress bandwidth or CDN cost dominates the bill, or the app needs provider independence → move only PDFs and figure assets to dedicated object storage (Cloudflare R2, Backblaze B2 or S3-compatible) behind the existing server-only signed-URL layer; keep Postgres/Auth on Supabase. Never store PDFs in Postgres.
- Real traffic or commercial launch → Vercel Pro (or Cloudflare Pages).
- Recommendation quality plateaus with tag/subject scoring → add embedding similarity in Postgres via `pgvector` first; adopt a dedicated vector database only if vector/query volume outgrows Postgres ANN or needs independent scaling.
- Parsing needs durable retries and progress fan-out → Trigger.dev.
- AI free-tier limits throttle real users → paid AI capacity or the multi-provider/key-pool routing described below.
- AI generation traffic starts starving PDF ingestion → split task providers and key pools.

### AI provider strategy: now vs after release

**Now (testing and early beta): one `GEMINI_API_KEY` and one Gemini surface for everything.** Parsing (heuristics fallback, typed structuring, scanned/handwritten vision, bounded verification) and test generation all call the same provider. This keeps setup free and simple while the pipeline, prompts, response schemas, quota semantics and eval corpus are still changing quickly. The operational risk is that a burst of generation requests can consume the same free-tier RPM/RPD budget needed by imports, and that a single provider outage or 429 affects every AI feature. The per-user generation quota is the first line of defence, not a complete traffic-management strategy.

**After release: task-specific providers, multiple keys and explicit routing.** The generation code already isolates the request in `lib/generation/` with a provider-neutral normalised document shape (`GeneratedTestDocument`) and strict validation, which is the seam for this evolution.

1. **Split by task, not by feature page.** Define provider adapters for capabilities such as `pdf_structuring`, `vision_transcription`, `verification` and `test_generation`. Each task has a configured provider/model chain, so generation can run on a cheaper/faster provider or a different vendor without changing Review Studio, the database schema or the quota action. Keep prompts and strict normalisers per adapter; downstream code only accepts the normalised internal schema.
2. **Use key pools per provider with rotation and failover.** Store multiple server-only keys per provider (for example a main key plus overflow keys, or separate keys for free-tier testing vs production). On 429, 5xx, timeout or connection reset, mark that key/model slot unhealthy with a short cooldown, try the next eligible key once inside the remaining request budget, and otherwise fail over to the next provider in that task's chain. Do not retry the same key repeatedly when it is rate-limited. Track request budget/deadline across retries so Vercel's 60 s function limit is still respected.
3. **Keep quotas per user and per task.** Reserve quota atomically before calling any provider, refund on failed/invalid output, and keep parsing queues independent from generation traffic. Add provider/key-level observability (latency, error class, 429 rate, token usage, quota refusals) keyed only by non-sensitive identifiers; never log API keys, prompts containing copyrighted papers or answer keys in plaintext.
4. **Standardise output contracts before adding providers.** Parsing, verification and generation each need a normaliser plus adversarial unit tests, because provider JSON differences and instruction-following drift are the main hidden cost of multi-provider routing. Treat provider responses as untrusted input regardless of vendor.
5. **Evaluate before switching traffic.** Run a generation benchmark (answer-key validity, topic coverage, difficulty calibration, duplicate/ambiguity rate, explanation quality and latency/cost) alongside the existing 36-PDF ingestion golden eval. Route traffic gradually and keep a last-known-good provider/model per task.

This adds key management, prompt/adaptor drift, varying question quality and more observability surface, so it belongs after the single-provider path is stable and real traffic or free-tier limits justify it. Splitting parsing from generation removes head-of-line contention between two very different workloads while keeping a common review gate and quota model.

---

## 6. Data model

All identifiers are UUIDs. Two rules make history trustworthy:

1. **Publishing snapshots a `test_version`.** Editing a published test creates a new version; old attempts keep the old one.
2. **An `attempt` stores its own snapshot** of questions + marking scheme + question order. Results are reproducible even if the source test is edited or deleted.

| Table | Purpose | Key columns |
| ----- | ------- | ----------- |
| `profiles` | Public user data (1:1 with `auth.users`) | `username`, `display_name`, `xp`, `avatar_url` |
| `tests` | Mutable draft + discovery metadata | `owner_id`, `slug`, `visibility`, `status`, `exam_type`, `subject`, `difficulty`, `language`, `tags`, `settings`, `ai_generated`, `ai_generation_meta` |
| `test_versions` | Immutable published snapshot | `test_id`, `version`, `marking_scheme`, `settings` |
| `sections` | Optional timed/marks sections | `version_id`, `title`, `order_index`, `duration_minutes` |
| `questions` | Questions attached to a version | `type`, `prompt`, `options` (jsonb), `correct_answer` (jsonb), `explanation`, `topic`, `difficulty`, `marks`, `negative_marks`, `source_page`, `image_url` (private asset storage path), `confidence` |
| `attempts` | One user's run at one version | `status`, `started_at`, `ends_at`, `score`, `max_score`, `snapshot`, `integrity_flags` |
| `answers` | Per-question response | `attempt_id`, `question_id`, `response`, `is_correct`, `awarded_marks`, `time_spent_seconds` |
| `attempt_events` | Integrity + lifecycle log | `type`, `payload`, `created_at` |
| `tags` / `test_tags` | Normalised topics for filters and recommendations | `slug`, `kind` |
| `parse_jobs` | Upload → parse pipeline state and durable queue | `status`, `stage`, `progress`, `extracted`, `error`, `attempts`, `max_attempts`, `locked_at`, `locked_by`, `next_attempt_at`, `metrics` |
| `leaderboard_entries` | Denormalised best attempt per user/test version | `test_id`, `version_id`, `user_id`, `best_score`, `best_percentage`, `duration_seconds` |
| `test_ratings` | Signed-in community rating for a test | `test_id`, `user_id`, `rating` (1–5) |
| `reports` | Content reports / takedowns | `reason`, `status` |
| `rate_limits` | Per-user daily AI generation quota and free-tier-friendly throttling | `key` (for example `generate:daily:<user>:<UTC-date>`), `window_start`, `count`, `updated_at` |

**Why `options` is jsonb on `questions`:** options are always read together with their question, never queried independently, and attempts snapshot the whole question anyway. A separate table would add joins and migration churn for no analytical benefit. Tags stay relational because search and recommendations filter on them.

---

## 7. Ingestion pipeline

The parser is a pipeline of *small, inspectable stages*, not one magic prompt.

```
upload
  → validate (PDF signature, 15 MB cap, SHA-256 hash dedupe)
  → store in private bucket `question-papers`
  → enqueue durable parse_jobs row; process inline for the existing sync response
  → unpdf page inspection + coordinate text items + embedded image inventory
      ├─ typed page → two-column reflow, table detection, diagram asset extraction
      ├─ scanned page → optional OCRmyPDF/Tesseract when `OCRMYPDF_BIN` is set,
      │                 otherwise render page image for Gemini vision
      └─ handwritten/mixed page → Gemini multimodal transcription
  → heuristic parse
      (numbered questions, lettered or inline options, answer-key sections,
       answer tables/option labels/compact keys, inline Answer:/Ans: lines,
       fill-in-the-blank questions without options, marks, duration, confidence)
  → Gemini Flash structuring → zod-validated JSON
      └─ any failure or low question count → keep the heuristic document
  → second-model verification on vision/AI output (never overwrites answers;
      disagreements lower confidence below the review gate and add warnings)
  → normalise answers (choice labels, true/false, numeric, short text)
  → attach extracted figure asset paths; persist ingestion metadata
  → parse_jobs progress/attempts/metrics + warnings
  → draft test (status `review`) → Review Studio
  → publish immutable TestVersion
```

Robust-ingestion details:

- **Two-column reading order** uses page-space text coordinates grouped into rows, large-gap column segments and vertical zones, so left-column questions come before right-column questions.
- **Tables** are detected from pipe/tab/multi-space rows, preserved as pipe-delimited text inside the question prompt, and counted in document metadata.
- **Figures** embedded in the PDF are extracted as image assets into the private `question-assets` bucket; the server signs short-lived preview URLs for Review Studio, attempt and results pages.
- **OCR fallback:** `OCRMYPDF_BIN` enables an optional OCRmyPDF + Tesseract adapter (`OCR_LANGUAGES` controls languages). When unavailable, serverless deployments use Gemini vision, so no native OCR binary is required on Vercel.
- **Missing answer keys** produce a visible review checklist and missing-answer badges. Guided checks cover every missing answer and every low-confidence question before publish.
- **Confidence gate:** `REVIEW_CONFIDENCE_THRESHOLD = 0.65`. Questions below it block publish until edited or explicitly confirmed with "Mark reviewed"; editing clears confidence. Manually created questions (`confidence: null`) always pass.
- **Durable queue and bounded inline path:** `parse_jobs` stores attempts, `max_attempts`, lease owner/time and `next_attempt_at`. `POST /api/import` validates the PDF, stores it and enqueues a job. Typed text-layer imports run inline within `IMPORT_INLINE_BUDGET_MS` (default 35 s) and return the same synchronous response as before; scanned/handwritten imports or imports approaching the budget return HTTP 202 with a `jobId` instead of risking the 60 s serverless limit. `GET /api/import/[jobId]` exposes owner-scoped progress for the upload UI, which shows queued/processing/retrying states and opens Review Studio automatically when ready.
- **Recovery and idempotency:** `processParseJob` claims jobs atomically with configurable stale-lease recovery (`PARSE_JOB_STALE_LOCK_MS`, default 120 s), retries retryable failures with exponential backoff, and reuses a `testId` recorded on the job so a draft created just before an interruption is preserved instead of duplicated on retry. `POST /api/jobs/tick` (protected by `CRON_SECRET` or `JOB_WORKER_SECRET`) drains due jobs.
- **Stage timings:** every job stores per-stage durations in `parse_jobs.metrics.timingsMs`: `downloadMs`, `extractionMs`, `ocrMs`, `structuringMs`, `verificationMs`, `assetsMs`, `draftMs` and `totalMs`, plus handoff reason and inline budget for queue observability.
- **Bounded verification:** second-model verification runs for vision imports with a per-model timeout (`GEMINI_VERIFY_TIMEOUT_MS`, default 15 s; overall cap up to 45 s). If the primary verifier is unavailable or times out, it falls back to the structuring model when budget remains, otherwise it adds an explicit "verification skipped" warning instead of silently failing. Typed imports take the single structuring call fast path.
- **Artifacts:** extracted text is stored as JSON; original PDFs stay in `question-papers`; compressed figure assets are uploaded under `question-assets` with server-only access.

Current limits, stated plainly: embedded raster figures are extracted as figure assets, while page-region cropping of vector/scanned diagrams is still a follow-up. The importer requires either readable typed text, OCR output or a configured Gemini key for scans, and every imported draft keeps parser warnings and per-question confidence badges for human review.

### Structured output

```ts
type ParsedQuestion = {
  number: string;
  type: "single_choice" | "multi_choice" | "true_false" | "numeric" | "short_answer";
  prompt: string;
  options: { label: string; text: string }[];
  correctLabels: string[];        // empty when the key is missing
  correctAnswer: string | string[] | number | boolean;
  explanation?: string;
  topic?: string;
  difficulty?: "easy" | "medium" | "hard";
  marks: number;
  negativeMarks?: number;
  confidence: number;             // 0..1; null for manual questions
  sourcePage: number;
  imageUrl?: string;              // private question-assets storage path
};
```

Document metadata also records ingestion `mode` (`typed`, `scanned`, `handwritten`, `mixed`), OCR provider, two-column page count, table count, asset count and optional second-model verification summary.

### Review Studio (the real safety net)

- Editable question cards with parser-confidence and source-page badges.
- Add, duplicate, reorder or delete questions; switch question types; edit
  options and the answer key.
- Parser warnings stay visible until the draft is published.
- Import summary badges show detected document mode, OCR/vision path, table
  count, figure count, missing answers and low-confidence questions.
- Low-confidence questions show a "Mark reviewed" action; editing or confirming
  clears confidence so the server publish gate accepts the question.
- Missing-answer badges and the review checklist link missing keys back to the
  affected questions.
- Figure previews use short-lived signed URLs and can be removed from a card.
- Publishing is server-validated: at least one section and question, valid
  options, a matching answer key, valid settings and a satisfied confidence
  gate are required.
- Planned: PDF page thumbnails next to cards, merge/split question, and page-region
  diagram crop/upload.

### Measuring the parser

The golden-corpus harness in `scripts/golden-corpus.ts` generates **36 PDFs /
120 expected questions** covering typed basics, two-column layouts, tables,
embedded diagrams, answer-key variants, missing keys, scanned pages and
handwritten pages. `npm run eval:golden` runs the real ingestion pipeline and
writes the committed report at `docs/ingestion-eval-report.md`.

Latest report result (see the report for the per-case breakdown):

- Overall question recall/precision/F1: **100% / 100% / 1.000**
- Answer-key accuracy: **100%**
- Edit-rate proxy: **0%**
- Two-column pages reflowed correctly: **6/6**
- Table papers with detected tables: **5/5**
- Diagram papers with extracted figure assets: **4/4**
- Scanned + handwritten vision slice: **18/18 questions**, with second-model
  verification run on **6/6** vision cases
- Missing-key cases correctly surface review-gate warnings rather than being
  silently treated as complete

Typed categories run with Gemini disabled to isolate deterministic layout,
table and answer-key parsing; scanned and handwritten categories run through
Gemini vision plus the second-model verification pass. Metrics tracked on every
prompt/model change are question extraction F1, answer-key accuracy, edit-rate
proxy, gate/verifier flags and per-category recall/precision.

---

## 8. Exam engine rules

- **Question types:** single-choice, multi-select, true/false, numeric and short answer (exact match) work end-to-end. Rubric-graded subjective answers come later.
- **Server-authoritative timing:** the client countdown is cosmetic. `ends_at` in Postgres decides validity; autosave and submit reject attempts past the deadline, and the browser auto-submits when the timer reaches zero.
- **Autosave:** each answer change is debounced to a server action and mirrored to `localStorage`, so a reload on the same device resumes the same attempt. Saves are chained per question so an older response cannot overwrite a newer one. Server state is the source of truth.
- **Review controls:** JEE-style "Mark for Review", "Mark for Review & Next", "Save & Next" and "Clear Response" actions, with palette states for answered / not answered / marked / answered & marked. Review marks persist locally per attempt and are summarized in the submit confirmation; they do not change grading.
- **Submit flow:** confirming submit (or the final auto-submit tick) immediately freezes the timer, disables all answer and navigation controls and shows a lock overlay, flushes any pending debounced answer, then submits. Controls unlock only if submission fails. On the server, grading writes every answer row in one bulk SQL update, so an 80-question attempt does not issue 80 sequential remote writes.
- **Settings:** duration, negative marking, shuffle questions/options, attempts allowed, when to reveal answers (immediately / after deadline / never), pass mark, timer visibility. Settings are stored on the immutable version, so editing a draft never changes the live test.
- **Attempts allowed:** enforced on start; a valid in-progress attempt resumes instead of consuming another attempt.
- **Integrity signals:** tab hiding, window focus loss, paste and copy events are stored in `attempt_events` and summarised for the test owner on results. They are advisory flags, never automatic bans, and a failed signal log never blocks the exam.
- **Immutable attempts:** once submitted, the snapshot and marking scheme cannot change. Regrading is an explicit, auditable operation.
- **Answer secrecy:** the attempt page sends only prompt, options and marks; correct answers and explanations stay in the server snapshot until results.
- **Section timers:** when every used section has a duration, the server builds contiguous section windows from the attempt start. Saves outside the active section are rejected, the runner locks navigation to that section, and the overall duration caps the final window. If any used section lacks a duration, the test falls back to one overall timer. The editor shows section marks and durations.

---

## 9. Scoring and analytics

Scoring is a **pure function** in `packages/core`, unit-tested, and used by both the server (authoritative) and the client (instant preview).

```
awarded = correct ? marks : attempted ? -negativeMarks : 0
```

- **Multi-select:** all-or-nothing by default; optional partial credit = `marks × (correctPicks − wrongPicks) / correctCount`, floored at 0.
- **Numeric:** tolerance-based comparison; formatting (`1,000` vs `1000`) is normalised.
- **Marks division:** by section, topic, difficulty, question type, plus correct / incorrect / unattempted counts.
- **Accuracy** = correct ÷ attempted. **Speed** = median and per-question time.
- **Percentile** against the cohort that attempted the same test version.
- **Improvement:** pure functions in `packages/core/src/analytics.ts` compare the current attempt with the previous graded attempt and the personal best — score, percentage, accuracy and time deltas, plus per-topic deltas sorted weakest first. Topics below 60% of marks are flagged as weak topics, and the results page answers "what improved and what regressed?" in one screen.
- **Advanced breakdown:** `buildPerformanceRows` aggregates marks, accuracy and per-question answer time by section, difficulty or topic. The results page adds grouped score/accuracy/time bars, time-distribution donuts, an accuracy-versus-score bubble plot and strongest/weakest section cards. All charts are dependency-free, server-rendered SVG/CSS.
- **Profile analytics:** `buildProfileAnalytics` combines completed attempts into summary metrics, favourite section/topic, most-attempted test, strongest/weakest areas, a weekday × four-hour activity heatmap and a topic × difficulty performance heatmap. `/dashboard/analytics` supports test and time-range filters (`30`, `90`, `365` or all time) and reads the latest 200 completed attempts.
- **History:** `/dashboard/attempts` filters by test and status, sorts newest/oldest/best/worst, and renders a dependency-free SVG score trend chart. The results page shows the same trend for the test with the current attempt highlighted.

---

## 10. Community: search, leaderboards, recommendations

### Search and filters

- Postgres `tsvector` (title, description, exam type, subject and tags) + `pg_trgm` for typo tolerance, with a GIN expression index applied by `npm run db:setup`.
- Filters: exam type, subject, difficulty, duration bucket, language, tags and question count.
- Sort: relevance, newest, most attempted and title. Pagination and every filter live in the URL for shareable searches.
- `/discover` renders server-side for fresh results. Public test pages expose SEO metadata, OpenGraph images, `/sitemap.xml` and `/robots.txt`; unlisted tests are `noindex`, and private tests are never indexed or listed.
- Unlisted and public tests require a content-rights attestation. Public content has a signed-in report flow that records the reason and details in `reports`.

### Leaderboards

- **Per test, per version:** `leaderboard_entries` is keyed by `(test_id, version_id, user_id)`. Each immutable test version has its own board, and the public leaderboard page defaults to the latest published version with a version selector for older boards.
- **Ordering:** higher percentage first, shorter duration breaks a percentage tie, then earlier achievement. Exact ties share a rank and the next competitor skips the used positions. Deleted tests are excluded from boards, and the grading transaction upserts the best attempt per version.
- **Retakes:** a retake increments that version's attempt count and replaces the stored best only when the new result is better under the same ordering. The migration and `packages/db/sql/phase5-discovery.sql` backfill older graded attempts from immutable attempt rows.
- **Global:** XP is the sum of percentile points across a student's best result on each public test, deduplicated across versions, with a minimum of 3 public tests to qualify. Private, unlisted and deleted tests do not count.
- Results pages link directly to the attempt's version board and show the current rank when available. Public test pages show the latest version board.

### Ratings and recommendations

- **Ratings:** signed-in non-owners can save a 1–5 rating per test in `test_ratings`; owners cannot rate their own test. Public cards, test pages and recommendation cards show the average and count.
- **v1 recommender:** pure scoring in `packages/core` combines Jaccard tag overlap (40), same subject (20), same exam type (14), difficulty/language context, time-decayed popularity (up to 10), freshness (up to 6) and Bayesian-smoothed ratings (up to 8). Attempted tests and the current test are excluded.
- Recommendations appear under the results page, under the public test page ("Related to …") and are computed from a capped candidate pool so page loads stay fast.
- **v2:** embeddings (`pgvector`) of title + topics + sample questions for semantic similarity; collaborative signals once there is traffic.

---

## 11. Roadmap

Estimates assume **one developer, ~15–20 h/week**, including tests but excluding marketing.

| # | Phase | Scope | Exit criteria | Est. | Status |
| - | ----- | ----- | ------------- | ---- | ------ |
| 0 | **Foundations** | Monorepo, strict TS, CI, schema v0, Supabase wiring, design system, deploy skeleton, docs | CI green, app deployed, migrations generated, landing page live | 3–4 d | Complete |
| 1 | **Auth & shell** | Email/password signup/login, profile trigger, dashboard shell, RLS applied and verified | A user can sign up, log in, see their dashboard; protected routes redirect; no cross-user reads | 3–4 d | Complete |
| 2 | **Vertical slice** | Manual editor, PDF upload, extraction, heuristics, AI structuring, Review Studio, publish, timed attempt, scoring, results | A real 20-question typed paper goes PDF → score in < 5 min with ≤ 10% manual fixes; reload resumes; private data isolated | ~2 wk | Complete |
| 3 | **Exam engine hardening** | All question types, sections, negative marking, auto-submit, answer review, breakdown UI | Deadline enforced server-side; every setting behaves as specified | 1.5 wk | Complete |
| 4 | **History & improvement** | Attempt list, retake comparison, deltas, trend charts, weak topics | "You improved +12 marks; weak in Organic Chemistry" | 1 wk | Complete |
| 5 | **Public library & leaderboards** | Visibility, slugs, SEO pages, OG images, FTS + trigram search, filters, sort, pagination, reporting, rights attestation, per-test and global boards | Search + filters return correct, shareable results; grading updates leaderboards | 1.5 wk | Complete |
| 5.5 | **Advanced analytics** | Section/difficulty/topic bars, time donuts, score-vs-accuracy plots, strong/weak signals, filtered profile analytics, favourite topics/sections, activity and topic-difficulty heatmaps | Results and profile explain where marks and time went, and what to practise next | 3–4 d | Complete |
| 6 | **Recommendations & board polish** | Version-scoped boards, tie/retake/deleted-test hardening, ratings, similar tests on results and test pages | Boards correct under ties and retakes; recommendations are relevant and fast | 1 wk | Complete |
| 7 | **Robust ingestion** | Scans, handwriting via vision model, two-column/table and embedded image/diagram extraction, verification pass, confidence gating, durable queue, golden eval harness | ≥ 90% answer-key accuracy on typed, ≥ 75% on handwritten; edit rate tracked; migration, report and docs shipped | 2–3 wk | Complete |
| 7.5 | **Ingestion latency & reliability** | Stage timings in job metrics, bounded inline budget, HTTP 202 async handoff for scans/handwriting/over-budget work, status polling and auto-open Review Studio, bounded vision verification timeouts | Fast text-layer imports stay synchronous; slower imports survive under the 60 s Vercel limit with visible progress/retry states and recorded stage timings | 2–3 d | Complete |
| 8 | **AI test generation** | Topic → generated test with key + explanations, difficulty/duration targets, quotas and AI labelling, same review flow | "Generate 20 MCQs on photosynthesis, 30 min" works | 1 wk | Complete |
| 9 | **Launch hardening** | Production deployment + smoke checks verified; remaining: auth/email/password reset, full E2E CI, load test, broader rate limits, moderation, a11y, PWA, analytics, privacy notice/terms, backup runbook, post-launch ideas | Beta checklist signed off | 2 wk | In progress |

### Milestones

- **M1 — end of Phase 2 (~3 weeks):** demoable "PDF → timed exam → score". The go/no-go moment.
- **M2 — end of Phase 4 (~5–6 weeks):** private product: create, take, retake, track improvement.
- **M3 — end of Phase 6:** public library, search, share pages, version-scoped leaderboards, ratings, recommendations and advanced personal analytics live.
- **M3.5 — end of Phase 7.5:** robust ingestion live: typed/scanned/handwritten PDFs, reflow, tables, figure assets, verification, review gate, durable queue, bounded inline handoff and status polling.
- **M4 — end of Phase 9 (~14–16 weeks):** v1.0: AI generation (shipped in Phase 8), launch hardening and full E2E coverage.

Phase 2 shipped in this order:

1. Manual question editor (also serves as the Review Studio base).
2. Upload + text extraction with scan rejection.
3. Heuristic segmentation (numbering, options, answer key, marks, duration).
4. Gemini structuring with zod validation and heuristic fallback.
5. Review Studio: fix, add, duplicate, reorder, delete, confidence.
6. Publish immutable version + versioned exam settings.
7. Exam runner: timer, palette, autosave, resume, auto-submit.
8. Scoring + results breakdown and answer review.

Phase 3 shipped in this order:

1. Fill-in-the-blank and inline-answer import, including a Gemini fallback path when the heuristic finds no numbered questions.
2. Section-window timing and section marks, enforced in the save action and reflected in the runner.
3. Integrity signal capture, attempt flags and an owner-only results summary.
4. Topic and question-type breakdowns on results.
5. Loading skeletons for dashboard, take and attempt routes to make navigation feel immediate.
6. Unit tests for section windows and expanded parser coverage, plus short-answer coverage in `verify:import`.

Phase 4 shipped in this order:

1. Submit lock and performance hardening: freeze the timer, disable controls and overlay immediately on submit, chain autosaves and flush pending answers, and grade answer rows with one bulk `jsonb_to_recordset` update.
2. JEE-style review controls: Mark for Review, Mark for Review & Next, Save & Next, Clear Response, reviewed palette states and submit-time marked count.
3. Attempt history filters by test, status and sort, plus a dependency-free SVG score trend chart.
4. Results comparisons against the previous attempt and personal best for score, percentage, accuracy and time, with per-topic deltas and weak-topic detection.
5. Pure analytics module and delta tests in `packages/core`, plus results-page trend chart.
6. Explicit warnings and roadmap tracking for deferred embedded image and table extraction.

Phase 5 shipped in this order:

1. Public library with full-text and trigram search, URL-synced filters, sort and pagination.
2. Shareable public test pages with author, tags, community stats, leaderboard teaser, copy-link action and dynamic OpenGraph images.
3. SEO metadata, sitemap and robots rules, with unlisted tests kept out of search engines.
4. Content-rights attestation for unlisted/public tests, plus a signed-in report form and report persistence.
5. Per-test leaderboards and a global percentile-XP board. Grading upserts `leaderboard_entries` atomically, and a SQL backfill covers attempts graded before Phase 5.
6. Discovery filter unit tests and E2E coverage for public publishing, library search, test share pages and leaderboards.

Phase 5.5 shipped in this order:

1. Pure section/difficulty/topic aggregation with per-question answer time, plus profile-level summary, favourite and extreme-area helpers in `packages/core`.
2. Dependency-free SVG/CSS chart components: grouped bars, donuts, accuracy-vs-score bubbles and heatmaps.
3. Results-page advanced breakdown with strong/weak section signals and separate section/difficulty charts.
4. `/dashboard/analytics` with test/time-range filters, KPI cards, favourite section/topic, most-attempted test, activity and topic-difficulty heatmaps and a score trend.
5. Unit tests for advanced aggregation, profile analytics, empty profiles and analytics filter parsing; E2E assertions for results charts and the filtered profile analytics page.

Phase 6 shipped in this order:

1. Pure leaderboard ordering helpers and tests for ties, faster-time tiebreaks, earlier achievement, retakes and shared exact ranks.
2. Version-scoped `leaderboard_entries` with a data-safe migration and backfill, updated grading upsert, version selector on `/t/[slug]/leaderboard`, and deleted-test filtering. Global XP deduplicates each student's best version per public test.
3. Pure recommendation scoring with tag/subject/exam overlap, time-decayed popularity, freshness and Bayesian-smoothed ratings, plus unit tests.
4. Signed-in 1–5 test ratings, rating averages on public cards and test pages, and an owner/non-owner rating flow.
5. Similar-test recommendation rows on results and public test pages, plus E2E coverage for recommendations, ratings and second-version leaderboards.

Phase 7 shipped in this order:

1. Pure ingestion modules: coordinate-based two-column layout reflow, table detection/pipe preservation, review-gate helpers, verification types and expanded answer-key parsing/tests.
2. `unpdf` coordinate text extraction, page inspection, embedded image extraction and page rendering, plus private `question-assets` storage with signed preview URLs.
3. Gemini multimodal vision transcription for scanned/handwritten pages, table text and figure reference mapping, optional OCRmyPDF/Tesseract adapter, and second-model verification that lowers confidence without overwriting answers.
4. Durable `parse_jobs` queue migration (`0004`), atomic claim/retry/stale-lock worker, authenticated `POST /api/jobs/tick`, `worker:tick` and Cloudflare Worker cron example, while keeping the synchronous upload response.
5. Review Studio checklist, import summary badges, missing-answer/low-confidence markers, "Mark reviewed" clearing, figure previews and the server-enforced publish gate.
6. Golden-corpus generator and eval runner (36 PDFs / 120 questions), committed metrics report at `docs/ingestion-eval-report.md`, and updated docs/roadmap.

Phase 7.5 shipped in this order:

1. Bounded inline import budget (`handoff.ts`) with deadline-aware Gemini timeouts/retries and immediate background handoff for scanned/handwritten or over-budget imports.
2. Stage timing capture persisted in `parse_jobs.metrics.timingsMs` for download, extraction, OCR, structuring, verification, assets, draft creation and total time.
3. Owner-scoped `GET /api/import/[jobId]` status endpoint, upload UI polling/progress/retrying states and automatic Review Studio navigation; draft `testId` reuse preserves partial drafts across retries.
4. Faster typed fast path (single structuring call) plus bounded vision verification with explicit timeout/fallback warnings and configurable stale-lease recovery.
5. Unit tests for handoff budget helpers, timing assertions in `verify:import`, and `verify:async-import` browser/worker coverage for queue handoff and polling.

Phase 8 shipped in this order:

1. Generation input schema, strict normaliser and pure daily-quota policy with unit tests, plus `tests.ai_generated` / `tests.ai_generation_meta` migration (`0005`).
2. Single bounded Gemini structured-output generation call with friendly error mapping, one transient retry and deadline handling.
3. Atomic per-user UTC-day quota reservation in `rate_limits` before calling Gemini, refund on failure, and reset/disable states in the UI.
4. `/dashboard/generate` form with topic, subject/exam level, count, duration, difficulty, style and extra guidance, plus dashboard, tests-page and navigation entry points that open Review Studio automatically on success.
5. Persisted AI-generated labelling in Review Studio, owned test pages, public test pages (with a disclosure notice), discovery cards and recommendation cards.
6. `verify:generate` browser/database verification covering generation, quota consumption, metadata, Review Studio handoff, publish and public AI disclosure.

Phase 9 app-side launch hardening (2026-12-20):

1. Auth/email hardening: `safeNextPath` redirect validation, `requestPasswordResetAction`, `updatePasswordAction`, `/forgot-password`, `/reset-password`, callback recovery handling, non-enumerating messages, rate limits on sign-up/sign-in/reset, and legal links on auth screens. Production SMTP/Resend credentials remain an account-holder setup step documented in `docs/launch-runbook.md`.
2. Legal and content-rights foundation: shared `LegalShell`, `/privacy` (including third-party AI processing disclosure), `/terms` and `/content-policy` (reporting/takedown), linked from landing/auth footers and indexable in sitemap/robots.
3. Broader server-side rate limiting in Postgres (`rate_limits` via `consumeRateLimit`/`RATE_LIMIT_RULES`) across imports/uploads, reports, ratings, attempts, AI generation, draft save/publish, auth and client error telemetry; fail-open logging preserves availability.
4. Moderation and takedown: `ADMIN_EMAILS` allowlist (`requireAdmin`), report queue and status transitions, soft-delete takedown transaction resolving open reports, admin nav visibility and guarded `/dashboard/admin` with funnel/error metrics.
5. Observability: server-only `telemetry_events` migration `0006_bored_marauders.sql` + RLS, `trackEvent`/`captureError`, authenticated telemetry error route, client error boundary, and funnel/error instrumentation across auth/import/generation/publish/attempt/community/cron paths.
6. PWA/offline resilience: manifest and generated icons, production-only service worker with network-first navigation fallback to `/offline.html`, skip-to-main-content link and landmarks, and `ExamRunner` device backup kept until successful submit with online/offline status, pending-answer retry and accessible focus-trapped/Escape submit dialog.
7. Launch verification and docs: unit tests for policies/redirects/allowlist, `e2e/hardening.spec.ts`, Playwright critical-path CI job, `scripts/load-test.mjs` (`npm run load:test`), and `docs/launch-runbook.md` covering SMTP, moderation, rate limits, telemetry, PWA, accessibility, load testing, backup/restore and rollback.

Production deployment readiness (2026-12-20; Phase 9 schema/RLS and app rollout):

1. Vercel production deployment at <https://exam-forge-swart.vercel.app> with `apps/web` as the project root, Node 22, production environment variables and the corrected `NEXT_PUBLIC_APP_URL`; Supabase Site URL and redirect URLs configured.
2. Cloudflare Worker cron (`scripts/cloudflare-cron-worker.mjs`) runs every 2 minutes, calls authenticated `POST /api/jobs/tick?limit=1`, logs success/failure and exposes a small health response for deployment verification.
3. Production Supabase migrations `0000`–`0006` and RLS/storage setup verified; `0005` adds `ai_generated` and `ai_generation_meta`, and `0006` adds server-only `telemetry_events`.
4. Production smoke checks passed: `/api/health`, landing/theme persistence, discover/leaderboard, signup/login/dashboard/sign-out, typed PDF import (two papers, Gemini structuring), scanned PDF HTTP 202 queue handoff → Cloudflare cron → Review Studio auto-open, AI generation → quota → publish → public AI disclosure → discovery, and robots/sitemap/OG URL correctness.
5. Temporary production probe users, tests, storage objects, parse jobs and quota rows were cleaned up after verification. Phase 9 app code (`27985b6`) was deployed to production: `/api/health` reports phase `9`, the landing page shows Phase 9, `/privacy` `/terms` `/content-policy` `/forgot-password` `/reset-password` `/manifest.webmanifest` `/sw.js` `/offline.html` and icons return `200`, unauthenticated `/dashboard/admin` redirects to login and unauthenticated `POST /api/jobs/tick` returns `401`; the production login/signup/sign-out smoke passed with temporary users cleaned up. Remaining external launch actions (Resend SMTP setup, production `ADMIN_EMAILS`, backup/restore drill and private-beta sign-off) are tracked in section 21 and `docs/launch-runbook.md`.

---

## 12. Repository layout

```
.
├── apps/
│   └── web/                  Next.js 15 app
│       ├── src/app/          routes (landing, dashboard, exam, results)
│       ├── src/components/   app-level components
│       └── src/lib/          supabase clients, helpers
├── packages/
│   ├── core/                 types + scoring engine (pure, tested)
│   ├── db/                   Drizzle schema, migrations, client
│   └── ui/                   shared design-system components
├── scripts/                  env/DB/auth/import verification, golden corpus, load test and worker scripts
├── eval/golden-corpus/       generated golden PDFs (ignored; rebuilt by generator)
├── docs/                     ingestion eval report and launch/backup/restore runbook
├── e2e/                      Playwright specs (landing/public + Phase 2 critical path)
├── .github/workflows/ci.yml  quality (typecheck + lint + test + build) + Playwright critical path
├── ROADMAP.md                living task checklist
├── goal.txt                  original product brief
└── README.md
```

---

## 13. Local development

**Prerequisites:** Node.js 22+, npm 11+, Git. Optional for offline OCR: Python 3.12+ with OCRmyPDF/Tesseract and `OCRMYPDF_BIN` pointing at the binary; deployments without it use Gemini vision.

```bash
git clone https://github.com/Rahul-Sai-Indeevar/ExamForge.git
cd ExamForge
npm install
cp .env.example apps/web/.env.local   # fill Supabase keys when available
npm run dev                           # http://localhost:3000
```

| Script | What it does |
| ------ | ------------ |
| `npm run dev` | Next.js dev server |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm run typecheck` | TypeScript across every workspace |
| `npm run lint` | ESLint (web app) |
| `npm test` | Vitest unit tests (scoring, parser heuristics, editor validation, answer normalisation) |
| `npm run test:e2e` | Playwright specs (install browsers once with `npx playwright install`; public hardening suite runs in CI on a production build) |
| `npm run load:test` | Lightweight public-route load smoke test (configure with `LOAD_TEST_URL`, see runbook) |
| `npm run icons:generate` | Regenerate PWA manifest icons under `apps/web/public/icons/` |
| `npm run format` / `format:check` | Prettier |
| `npm run db:generate` | Generate SQL migrations from the Drizzle schema |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run db:setup` | Apply RLS policies, storage bucket and the signup trigger (idempotent) |
| `npm run env:check` | Validate env shapes, ping Auth, the Admin API and Postgres — prints no secrets |
| `npm run verify:auth` | Create/check/delete a temporary user to prove the signup trigger and cascade |
| `npm run verify:login` | Browser test of login → dashboard → sign out (needs `npm run dev` running) |
| `npm run verify:import` | Browser test of typed PDF → import API → parser/Gemini → Review Studio, including stage timing metrics (needs `npm run dev`) |
| `npm run verify:async-import` | Browser/worker test of scanned upload → HTTP 202 queue handoff → status polling → `jobs/tick` → Review Studio, plus budget handoff overrides (needs `npm run dev` and `npm run golden:generate`) |
| `npm run verify:generate` | Browser/database test of topic → Gemini generation → quota reservation → Review Studio AI notice → publish → public AI disclosure → exhausted quota lockout (needs `npm run dev`, `GEMINI_API_KEY` and env credentials) |
| `npm run golden:generate` | Regenerate the 36 golden PDF fixtures under `eval/golden-corpus/` |
| `npm run eval:golden` | Run the real ingestion pipeline against the golden corpus and write `docs/ingestion-eval-report.md` (uses `GEMINI_API_KEY` for vision cases when present) |
| `npm run worker:tick` | Call `POST /api/jobs/tick` on `APP_URL` with `CRON_SECRET` to drain retries (optional arg for limit) |

First-time setup after cloning:

```bash
npm install
cp .env.example .env
cp .env.example apps/web/.env.local
# fill both files with your Supabase keys (see section 14)
npm run env:check
npm run db:migrate
npm run db:setup
npm run dev
```

The app builds and runs **without Supabase credentials** — only auth, storage and database features need them. This keeps CI and new contributors unblocked.

If the dashboard times out on `db.<project-ref>.supabase.co:5432` after login, switch `DATABASE_URL` in both `.env` and `apps/web/.env.local` to the Supabase pooler (`<region>.pooler.supabase.com:6543`, user `postgres.<project-ref>`) and restart `npm run dev`. The direct database host is IPv6-only and is unreachable on some networks.

---

## 14. Environment variables

Copy `.env.example` to `apps/web/.env.local` for the Next app, and to `.env` for Drizzle CLI use.

| Variable | Required | Used by | Notes |
| -------- | -------- | ------- | ----- |
| `NEXT_PUBLIC_SUPABASE_URL` | Auth/DB | web | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Auth/DB | web | Publishable key (`sb_publishable_…`) or legacy anon JWT. Safe to expose. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | web, jobs | Secret key (`sb_secret_…`) or legacy service_role JWT. Never expose. |
| `DATABASE_URL` | DB | Drizzle CLI, server | Supabase pooled URI (`*.pooler.supabase.com:6543`, `postgres.<project-ref>` user, `?sslmode=require`); the direct `db.<project-ref>.supabase.co:5432` host is IPv6-only and may time out |
| `GEMINI_API_KEY` | Parsing, generation | server | Google AI Studio key (free tier). Required for scanned/handwritten vision (unless OCR provides usable text) and AI test generation. One key is shared during testing; future multi-provider/key-pool routing is described in section 5 |
| `GEMINI_MODEL` | Optional | server | Defaults to `gemini-3.5-flash-lite`; shared by parsing and generation unless overridden |
| `GEMINI_GENERATION_MODEL` | Optional | server | Generation model override; falls back to `GEMINI_MODEL` (default `gemini-3.5-flash-lite`) |
| `GEMINI_GENERATION_TIMEOUT_MS` | Optional | server | Generation request budget in ms (default `45000`, clamped `5000`–`55000`) |
| `GENERATION_DAILY_LIMIT` | Optional | server | Per-user AI test generations per UTC day (default `5`, clamped `1`–`100`); failed generations are refunded |
| `GEMINI_VERIFY_MODEL` | Optional | server | Second-model verification model for vision output; defaults to `gemini-3.5-flash` (falls back to the structuring model) |
| `GEMINI_VERIFY_TIMEOUT_MS` | Optional | server | Per-model verification timeout in ms (default `15000`, clamped `5000`–`45000`); overall cap is twice this value, max `45000` |
| `IMPORT_INLINE_BUDGET_MS` | Optional | server | Inline upload budget before handing work to the queue (default `35000`, clamped `1000`–`45000`); keep below the 60 s Vercel Hobby limit |
| `PARSE_JOB_STALE_LOCK_MS` | Optional | server | Stale parse-job lease timeout in ms (default `120000`, clamped `60000`–`1800000`) |
| `OCRMYPDF_BIN` | Optional | server | Path to OCRmyPDF binary; enables optional offline OCR before vision fallback |
| `OCR_LANGUAGES` | Optional | server | Tesseract language list passed to OCRmyPDF, defaults to `eng` |
| `CRON_SECRET` / `JOB_WORKER_SECRET` | Worker | server | Shared bearer secret for `POST /api/jobs/tick`; either name is accepted |
| `ADMIN_EMAILS` | Admin | server | Comma/whitespace-separated allowlist of emails for `/dashboard/admin` moderation and funnel/error views; empty disables admin access |
| `APP_URL` | Optional | scripts | Base URL used by `worker:tick` and the Cloudflare cron example; defaults to `http://localhost:3000` |
| `NEXT_PUBLIC_APP_URL` | Links | web | e.g. `http://localhost:3000` (no trailing slash in production) |
| `NEXT_PUBLIC_APP_NAME` | UI | web | Defaults to `ExamForge` |

Production SMTP (Resend) is configured in Supabase Auth rather than app env vars; steps and verification are in [docs/launch-runbook.md](docs/launch-runbook.md).

---

## 15. Database workflow

```bash
# 1. Edit packages/db/src/schema.ts
# 2. Generate SQL
npm run db:generate
# 3. Review the generated file in packages/db/drizzle/
# 4. Apply (needs DATABASE_URL)
npm run db:migrate
```

Row Level Security policies live in `packages/db/sql/rls.sql` because they are table- and role-level concerns that Drizzle doesn't model. They are applied with `npm run db:setup`, together with `packages/db/sql/auth-trigger.sql` (profile creation + cascade), `packages/db/sql/phase5-discovery.sql` (trigram extension, search/trigram indexes and idempotent version-scoped leaderboard backfill) and `packages/db/sql/storage.sql` (private `question-papers` and `question-assets` buckets). All files are idempotent and must be re-checked whenever a table gains a new access path. The Phase 6 migration `0003_shallow_roxanne_simpson.sql` rebuilds the board by `(test_id, version_id, user_id)` and adds `test_ratings`; the Phase 7 migration `0004_bouncy_puppet_master.sql` adds parse-job queue columns, and `questions.image_url` stores private figure asset paths; Phase 8 migration `0005_familiar_reavers.sql` adds `tests.ai_generated` (boolean, default false) and `tests.ai_generation_meta` (jsonb). Phase 9 migration `0006_bored_marauders.sql` adds `telemetry_events`; `rls.sql` makes it server-only (no client policies) and includes self-write/read policies for ratings. `rate_limits` also serves fixed-window request limits (hashed identifiers) and the existing AI daily quota.

**Data access model:** Supabase's "Grant API access to new tables automatically" is intentionally **disabled**. The browser never queries tables through PostgREST; the Next.js server reads and writes through Drizzle (server-scoped queries) and uses Supabase only for Auth and private object storage. RLS policies are still applied as defense-in-depth in case grants are added later. Question rows with answer keys are therefore never client-readable. `/api/import` uses the service role to store the PDF, then Drizzle for every row write.

---

## 16. Quality gates

- **Unit tests (Vitest):** scoring, negative marking, multi-select partial credit, numeric tolerance, breakdown aggregation, parser heuristics including fill-in-the-blank and expanded answer-key formats, two-column layout reflow, table detection/preservation, ingestion review-gate helpers, eval aggregation, section windows and deadline boundaries, editor validation, answer normalisation, generation input validation/normalisation and quota-key/reset policy, improvement/regression deltas, per-topic comparisons, weak-topic detection, advanced section/difficulty/profile analytics, activity and topic-difficulty heatmap aggregation, analytics filter parsing, discovery filter parsing and duration/question-count buckets, leaderboard tie/retake ordering, recommendation scoring/exclusions/smoothed ratings, rate-limit policies, safe redirect validation and admin allowlist parsing.
- **Integration:** RLS policies (a user must not read another user's private test or answers), plus `verify:auth`, `verify:import`, `verify:async-import` and `verify:generate` scripts that create and clean up temporary users, storage objects and rows. `verify:import` imports both an MCQ paper and a fill-in-the-blank paper and checks recorded stage timings; `verify:async-import` proves scanned and budget-exhausted uploads return a queued job id, poll status and open Review Studio after a worker tick; `verify:generate` proves a topic prompt produces a quota-tracked, metadata-bearing draft in Review Studio that can be published with persistent public AI labelling, then verifies the exhausted-quota lockout.
- **E2E (Playwright):** landing/auth pages, public discovery/leaderboard rendering, hardening surfaces (`e2e/hardening.spec.ts`: legal pages, recovery routes, manifest/icons/SW/offline HTML, skip link, production offline fallback) and the critical path `create → publish → attempt → retake → compare → analytics → publish publicly → discover → leaderboard`. It covers the submit lock overlay and frozen timer, JEE review controls, mark persistence, comparison deltas, results section/difficulty charts, filtered profile analytics, history filters, similar-test recommendations, community ratings, version-scoped leaderboards after a second publish, public search, dynamic OG images, leaderboard updates after grading and a non-owner report submission. The typed-PDF import path has a dedicated browser script.
- **Ingestion evaluation:** `npm run eval:golden` runs the 36-PDF / 120-question golden corpus through the real extraction and parsing pipeline and writes `docs/ingestion-eval-report.md` with recall/precision/F1, answer-key accuracy, edit-rate proxy, review-gate/verifier flags and per-case diagnostics. CI runs the deterministic unit suites; run the eval before and after prompt/parser/model changes.
- **CI:** `quality` (`typecheck → lint → test → build`) on every push and PR, plus `e2e` (production build + Chromium Playwright public/hardening coverage including the offline service-worker fallback; the DB-backed community page check and authenticated Phase 2 spec skip automatically without `DATABASE_URL` / Supabase credentials). Load smoke is `npm run load:test` against local/preview targets.

No feature is "done" without at least one automated test on its core rule.

---

## 17. Security, integrity and privacy

- **Authorization:** every query goes through RLS or an explicitly scoped server function. Service-role keys stay server-side only. `/dashboard/admin` requires an email in server-side `ADMIN_EMAILS`; non-admins receive 404.
- **Uploads:** MIME/signature checks, 15 MB cap, SHA-256 dedupe, private `question-papers` and `question-assets` buckets read only by the server, short-lived signed preview URLs for figures, rate limits on import creation and a scheduled cleanup of source PDFs after publishing (planned).
- **Exam integrity:** server clock, immutable attempts, answer keys withheld until submission, rate-limited attempt creation and submissions, and advisory integrity events. Offline answers are backed up in browser storage and only cleared after the server accepts the submit redirect.
- **Rate limits:** fixed-window Postgres counters on auth (sign-in/sign-up/password reset), imports/uploads, reports, ratings, attempts, draft save/publish and client error telemetry; identifiers are SHA-256 truncated, never raw email. AI generation keeps its atomic per-user UTC-day quota with refund on failure.
- **Recovery and privacy:** password recovery uses Supabase Auth email links through a safe `/auth/callback?next=/reset-password` redirect; responses do not reveal whether an email exists. Privacy policy, terms and content-policy/takedown pages are public at `/privacy`, `/terms` and `/content-policy`.
- **AI privacy and disclosure:** parsed PDF content and generation prompts are sent to Google's free Gemini tier, which may use inputs to improve its products. The upload and generation screens disclose this; test owners must attest to content rights for public/unlisted tests, and AI-generated tests are labelled in Review Studio, owned pages, public pages and discovery cards. No third-party analytics/ad trackers are added; first-party telemetry excludes document contents, answers, passwords and emails.
- **Content rights and moderation:** uploads require an ownership attestation; public tests have a report button, report queue, takedown soft-delete/archive action and a takedown/reporting guide in `/content-policy`.
- **PII:** no phone numbers, no ID verification, no payment data in v1.

---

## 18. Decisions log

| Date | Decision | Rationale |
| ---- | -------- | --------- |
| 2026-12-15 | **Repo name: ExamForge** | "Forge a test from a paper" — action-oriented, brandable |
| 2026-12-15 | **Next.js + Supabase + Drizzle, npm workspaces + Turborepo** | One language, free managed Postgres/Auth/Storage, typed SQL |
| 2026-12-15 | **No Trigger.dev in the MVP** | Free-tier only; inline streamed parsing is enough until OCR arrives |
| 2026-12-15 | **Digital PDFs first, handwriting in Phase 7** | Ship the vertical slice fast; Phase 7 later added OCR/vision transcription plus mandatory review |
| 2026-12-15 | **Gemini Flash free tier for structuring** | Free, strong structured JSON, same code path upgrades to paid |
| 2026-12-15 | **Immutable `test_version` + attempt snapshot** | History and results must stay reproducible after edits |
| 2026-12-15 | **Options stored as jsonb on questions** | Always read with the question; avoids joins and migration churn |
| 2026-12-15 | **Manual editor before the parser** | Keeps the product usable when parsing fails; becomes the Review Studio |
| 2026-12-15 | **Vertical slice as M1** | Proves the whole idea before investing in community features |
| 2026-12-15 | **Supabase new API keys** (`sb_publishable_…` / `sb_secret_…`) | Current Supabase projects issue opaque keys, not JWTs. `env:check` accepts both formats. |
| 2026-12-15 | **Disable automatic API grants, access tables via Drizzle** | Keeps PostgREST from exposing tables and answer keys; RLS remains defense-in-depth |
| 2026-12-15 | **Email/password auth first, Google OAuth deferred** | Confirmation emails are off in beta; Google adds setup cost without blocking the slice |
| 2026-12-15 | **Server-rendered dashboard via Drizzle** | One data path, no client-side table access, no N+1 auth calls (React `cache`) |
| 2026-12-15 | **Inline import route, no queue in Phase 2** | One Gemini call per typed PDF fits the Hobby 60 s limit; DB queue + free cron arrives with OCR |
| 2026-12-15 | **Heuristic parser is always the fallback** | A bad or missing AI call must still produce a reviewable draft; the draft is never auto-published |
| 2026-12-15 | **Settings stored on each test version** | Published settings are part of the immutable contract; draft edits cannot change a live test |
| 2026-12-15 | **One draft version per test** | Prevents duplicate draft forks; cloning is idempotent and review always has one target |
| 2026-12-15 | **Pin `gemini-3.5-flash-lite` as the default** | Google retired `gemini-2.5-flash` for new keys; the model stays configurable via `GEMINI_MODEL` and falls back to heuristics |
| 2026-12-15 | **launch scope stays text-layer PDFs** | Scans, handwriting, two-column ordering and figure crops are Phase 7, after the slice is measurable |
| 2026-12-15 | **Bulk answer grading with `jsonb_to_recordset`** | One round-trip on submit regardless of question count; avoids 80 sequential remote writes |
| 2026-12-15 | **Submit locks the client before flushing saves** | Freezes the timer and controls immediately; pending autosave answers are flushed before the submit action, and the UI unlocks only on failure |
| 2026-12-15 | **PDF images and tables deferred to a separate ingestion workstream** | Text-layer parser fixes should not be conflated with embedded asset and table extraction; the upload UI and docs warn users |
| 2026-12-15 | **Review marks are client-side only** | "Mark for Review" is a navigation aid persisted per attempt in `localStorage`; it never changes grading state |
| 2026-12-16 | **Public and unlisted tests require content-rights attestation** | Prevents publishing redistributed papers without an explicit declaration; private tests stay friction-free |
| 2026-12-16 | **Search uses a Postgres expression index plus trigram indexes** | Keeps discovery fast and typo-tolerant without adding a search service; `phase5-discovery.sql` is idempotent |
| 2026-12-16 | **Leaderboards started test-level in Phase 5** | Best attempt per user was correct across retakes; Phase 6 replaces the key with `(test_id, version_id, user_id)` because published versions are immutable |
| 2026-12-16 | **Global XP is computed from percentile points on public tests** | Prevents private-test farming and requires at least 3 public tests; the board is read dynamically from denormalised rows and deduplicates each student's best version per test |
| 2026-12-16 | **Leaderboard upserts happen in the grading transaction** | A submitted attempt and its best-score entry cannot diverge if the request is interrupted |
| 2026-12-16 | **Advanced analytics are pure core aggregation plus server-rendered charts** | Results and profile views stay consistent, testable and dependency-free; no chart bundle is shipped to the browser |
| 2026-12-16 | **Profile analytics re-grade the latest 200 snapshots and group sections/topics by title** | Keeps one page load inexpensive and lets repeated section/topic names aggregate across tests; immutable snapshots keep the maths reproducible |
| 2026-12-16 | **Profile activity heatmaps use UTC** | Server rendering is deterministic without storing a per-user timezone; the UI labels the UTC basis explicitly |
| 2026-12-17 | **Leaderboard rows are keyed by test version** | Published versions are immutable, so each version gets an independent board; global XP takes the best version per public test and deleted tests are filtered |
| 2026-12-17 | **Exact leaderboard ties share a rank** | Percentage, duration and achievement timestamp are compared in that order; exact ties use competition ranks and the next position is skipped |
| 2026-12-17 | **Ratings are one 1–5 row per signed-in user/test** | `test_ratings` supports rating signals without a separate review system; owners cannot rate their own test and RLS restricts writes |
| 2026-12-17 | **Recommendations are deterministic content scoring in `packages/core`** | Tag overlap dominates, with subject/exam context, time-decayed popularity, freshness and Bayesian-smoothed ratings; pure functions keep ranking testable and the candidate pool capped |
| 2026-12-17 | **Two-column reflow uses PDF coordinates, not text-stream order** | Grouping text items into rows/column segments/vertical zones reconstructs reading order without brittle heuristics on raw PDF operator streams |
| 2026-12-17 | **Tables stay as pipe-delimited text inside prompts** | Preserves row/column structure for LLM structuring and review without introducing a separate table editor or schema just for MVP |
| 2026-12-17 | **Scanned/handwritten pages use Gemini multimodal vision, with optional OCRmyPDF** | Keeps Vercel serverless deployments free of native OCR binaries while supporting an offline OCR path when `OCRMYPDF_BIN` is configured |
| 2026-12-17 | **Second-model verification never overwrites answers** | Discrepancies lower confidence below the review gate and add visible warnings; human review remains the source of truth |
| 2026-12-17 | **Publish gate threshold is 0.65 and editing/confirming clears confidence** | Low-confidence imports require explicit review or editing; manually created questions (`confidence: null`) are never blocked |
| 2026-12-17 | **Figure assets live in a private `question-assets` bucket** | Storage paths are persisted in `questions.image_url`; server-generated signed URLs keep answer content and diagrams non-public and short-lived |
| 2026-12-17 | **Durable DB queue with an inline fast path** | Keeps synchronous upload responses and existing E2E stable while adding leases, attempt limits, retry scheduling and a free cron-fed `jobs/tick` worker; Trigger.dev stays deferred |
| 2026-12-18 | **Bounded inline budget with HTTP 202 import handoff** | Vercel Hobby functions cap at 60 s; the upload request finishes fast text-layer imports synchronously and returns a queued job id for scanned/handwritten or over-budget work, while status polling opens Review Studio automatically |
| 2026-12-18 | **Vision-only bounded second-model verification** | Typed imports avoid an unnecessary extra model round-trip; vision verification has explicit per-model/overall timeouts with fallback/skip warnings and still never overwrites answers |
| 2026-12-18 | **Use one Gemini key for parsing and generation during testing** | Keeps free-tier setup and iteration simple while prompts, schemas and evals stabilise; document task-specific provider adapters, key pools and failover for post-release traffic isolation (section 5) |
| 2026-12-18 | **Generated tests are persisted drafts, not transient output** | `tests.ai_generated` and `tests.ai_generation_meta` drive Review Studio, quota-safe metadata and persistent AI labelling after publish without adding fake source-page/confidence data |
| 2026-12-18 | **Reserve generation quota atomically and refund on failure** | Locks one `rate_limits` row per user/UTC day before spending Gemini quota; failed, timed-out or invalid responses release the slot so users retry without losing allowance and concurrent requests cannot overspend |
| 2026-12-18 | **Treat generation output as untrusted and normalise strictly** | A response schema plus exact-count/option/answer/explanation validation prevents malformed or partial model output from entering Review Studio or bypassing answer-key checks |
| 2026-12-20 | **Production stack: Vercel Hobby + Supabase Free + Cloudflare Worker cron** | Keeps the beta on free tiers while using Vercel for Next.js, Supabase for Postgres/Auth/Storage and a 2-minute Cloudflare cron for queue draining; the Worker calls authenticated `POST /api/jobs/tick` and logs tick outcomes |
| 2026-12-20 | **Start semantic similarity with `pgvector` on Supabase, embedding test profiles rather than raw PDFs** | Metadata/topics/sections/question stems describe what a test teaches and recommend well; raw PDF text adds OCR boilerplate, copyright/privacy risk and answer-key leakage, and is better reserved for a separate search/RAG feature. Keeping vectors in Postgres avoids a new service until scale requires a dedicated vector DB |
| 2026-12-20 | **Strict exam mode is advisory and privacy-conscious, not certified proctoring** | Browser events can flag focus/fullscreen/clipboard anomalies for the attempt owner, but cannot prevent screenshots, second devices or determined cheating. Keep flags reviewable, obtain consent, avoid webcam/biometrics/lockdown browsers and disclose limits honestly |
| 2026-12-20 | **Rate limits and admin decisions are server-side Postgres/allowlist, not client checks** | Fixed-window hashed counters and `ADMIN_EMAILS` parsed on the server keep auth/import/attempt/moderation protections consistent across routes and fail closed on unauthorized admin access for non-admins (404); limiter writes fail open with logging to avoid taking down core actions |
| 2026-12-20 | **Telemetry is first-party, server-only and intentionally small** | `telemetry_events` with RLS and no client policies gives funnel/error visibility without a third-party tracker or document/answer/email payloads; Vercel logs remain the infrastructure fallback |
| 2026-12-20 | **PWA service worker only intercepts top-level navigations** | Network-first with cached `/offline.html` avoids stale API/server-action/RSC responses; exam answers stay in existing per-attempt localStorage keys until the server accepts submission |
| 2026-12-20 | **Legal pages are beta policies managed by the maintainer** | Privacy, terms and content-policy/takedown pages describe current AI processing, rights attestation and report/takedown workflow with a GitHub issue contact path until a custom domain/business contact exists |

---

## 19. Assumptions

- English-only UI and exam content for v1; the schema and parser tolerate other languages and `OCR_LANGUAGES` can expand OCR languages.
- Email + password sign-in in the current beta; Google OAuth is deferred. Password recovery is implemented; production SMTP/Resend and confirmation policy remain account-holder setup steps in `docs/launch-runbook.md`.
- Public tests are indexable by search engines; users attest to having the rights to uploaded material.
- Free-tier AI processing of uploaded papers and generation prompts is acceptable with disclosure; production-scale paid AI capacity and task routing are post-launch upgrades.
- AI-generated tests are drafts and always labelled AI-generated; the model can make mistakes, so human review before publishing remains expected.
- The local folder may stay `exam_point`; the canonical project name is **ExamForge**.

---

## 20. Non-goals for v1

- Replacing a real exam authority, certified proctoring, lockdown browsers, or credentialing. (An advisory, privacy-conscious strict exam mode is a post-launch idea below.)
- A marketplace with payouts.
- Mobile-native apps.
- Real-time multiplayer tests.
- Perfect parsing of every layout. The human review step exists on purpose.
- A dedicated vector database or separate object-storage provider before scale triggers justify them.

---

## 21. Next steps and post-launch ideas

### Where things stand

ExamForge is live at <https://exam-forge-swart.vercel.app> and **ready for a private beta**. **Phase 9 launch hardening is complete and deployed** (`27985b6`; production `/api/health` reports phase `9`). The remaining work is account-holder configuration, a backup/restore drill and beta feedback rather than new application code.

The first tagged beta is **`v0.9.0-beta.1`**; release notes and known limitations are in [CHANGELOG.md](CHANGELOG.md). The source is source-available under the [PolyForm Noncommercial License](LICENSE); commercial use requires a separate license.

**Verified in production**

- Vercel deployment with `apps/web` root, Node 22, config/secrets, corrected `NEXT_PUBLIC_APP_URL`, and Supabase Site/Redirect URLs; Phase 9 deployed and aliased to the production domain.
- Supabase schema through migration `0006` (including `telemetry_events`; `0005` adds `ai_generated` / `ai_generation_meta`) with RLS and storage verified.
- Cloudflare Worker cron running every 2 minutes and draining queued scanned/handwritten imports automatically.
- End-to-end smoke checks for auth, dashboard, typed PDF import, scanned PDF async import → Review Studio, AI generation → publish → discovery, leaderboards and SEO metadata.
- Phase 9 production checks: `/api/health` phase `9`, Phase 9 landing/dashboard UI, `/privacy` `/terms` `/content-policy`, `/forgot-password` `/reset-password`, manifest/icons/service worker/offline shell, login/signup/sign-out smoke, unauthenticated admin redirect and cron-tick `401`.
- Temporary probe users, tests, storage objects, jobs and quota rows cleaned up after checks.

**Implemented and verified in Phase 9**

- Password recovery flows and safe redirects, `/privacy` `/terms` `/content-policy`, broader rate limits, admin moderation/takedown queue, first-party telemetry/error capture, PWA manifest/service worker/offline shell, offline attempt backup/retry, accessible skip link/submit dialog, Playwright critical-path CI, load smoke and runbook.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run format:check` and `npm run build` pass; GitHub CI `quality` and `Playwright critical path` jobs pass; Playwright public/hardening specs pass against the production build (including the offline service-worker fallback); local load smoke passed with 0 errors and p95 ≈ 1.6 s.

**Remaining before opening public signup**

1. **Production email:** create a Resend account/API key, verify the sender domain, configure Supabase custom SMTP, set Site/Redirect URLs and test reset + confirmation email delivery (steps in `docs/launch-runbook.md`).
2. **Admin access:** set `ADMIN_EMAILS` in Vercel (server secret), redeploy if needed, and confirm the admin nav/queue works; never leave a temporary admin account behind.
3. **Backup + restore drill:** take a fresh database/storage backup and test a restore drill before public signup; re-run the production smoke checks after any env change.
4. **Beta feedback:** invite friends/colleagues to private beta and dogfood a real paper end to end, watching telemetry/errors and rate-limit/admin signals.

### Post-launch ideas (trigger-based)

These are intentionally deferred until usage or feedback justifies the added operational surface.

#### 1. Dedicated storage or Supabase upgrade

- **First upgrade:** move to Supabase Pro when DB > 400 MB, storage > 800 MB, or the Free project's idle pause threatens the beta. Keeping Postgres, Auth and Storage together is the lowest-migration step.
- **Dedicated object storage:** consider Cloudflare R2, Backblaze B2 or S3-compatible storage when PDF/figure volume, egress cost or CDN needs dominate, or when provider independence matters. Keep Postgres/Auth on Supabase and move only objects behind the existing private-bucket + signed-URL abstraction. Never put PDFs in Postgres.
- **Housekeeping regardless of provider:** source-PDF retention policy after publish, orphan-asset cleanup, per-user storage quotas and export/delete support.

#### 2. Semantic test similarity with embeddings

**Recommendation: embed a compact test profile, not raw PDF knowledge.**

- **Include:** title, description, exam type, subject, language, difficulty, tags, section titles, topic list and optionally question stems (prompts only).
- **Exclude:** answer keys, explanations, raw full PDF/OCR text, storage paths and private/unlisted tests. Raw PDF text is noisy, can expose copyrighted material and adds little recommendation signal; embedding answer keys risks leakage and inversion.
- **Versioning and visibility:** one vector per published `test_version`; re-embed on publish; index public tests only and remove/disable vectors when a test is deleted, unpublished or made private. Re-embedding on version change keeps recommendations aligned with immutable content.
- **Hybrid ranking:** keep deterministic content scoring and blend it with vector similarity, popularity, freshness and Bayesian-smoothed ratings; apply subject/exam/difficulty/language filters in SQL before ANN.
- **Start with `pgvector` in Supabase Postgres:** no extra service, transactional updates, RLS/filters and enough performance for beta-scale catalogues. Move to Qdrant/Pinecone/another vector DB only when vector count, query latency or independent scaling outgrows Postgres.
- **Separate future feature:** question-level or raw-PDF embeddings belong in duplicate detection, semantic search or a study/RAG assistant, not in test recommendations; store them separately with visibility/authorization and never index answers publicly.
- **Evaluate before switching traffic:** offline recall@k/nDCG plus online click/attempt/completion signals and an A/B test.

#### 3. Privacy, security and exam integrity

- **Email confirmation and MFA:** finish Resend SMTP setup and enable confirmation before public signup; add TOTP or Google OAuth later if users ask.
- **Strict exam mode (advisory, privacy-conscious):** request fullscreen and flag exits; record tab/window focus loss, paste/copy/right-click/selection events and beforeunload warnings; use browser-permitted display heuristics; persist server-timestamped `attempt_events` and show the attempt owner an integrity summary. Clearly state that browsers cannot prevent a second device, screenshots or determined cheating. No webcam, biometrics or lockdown browser in v1, no automatic bans — flags are reviewed, with consent and retention limits.
- **Remaining general hardening:** CSP/security headers, account deletion/export, secret rotation drills, dependency scanning, automated alert thresholds for `telemetry_events` errors and scheduled retention/cleanup jobs.
- **Moderation follow-ups:** automated owner/applicant notice emails, appeal timeline and repeat-infringer account suspension after beta feedback shows the need.

---

## 22. License

ExamForge is **source-available** under the [PolyForm Noncommercial License 1.0.0](LICENSE), copyright © 2026 Rahul Sai Indeevar.

You may view, study, run and modify the source for noncommercial purposes. Commercial use — including offering ExamForge or a derivative as a paid or ad-supported service — requires a separate written commercial license. This is not an OSI-approved open-source license.

For commercial licensing, open an issue at <https://github.com/Rahul-Sai-Indeevar/ExamForge/issues>.
