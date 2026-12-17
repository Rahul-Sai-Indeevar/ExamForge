# ExamForge

**Turn any question-paper PDF into a timed, auto-scored mock test.**

Upload a PDF of questions and answers → review the parsed questions → publish a timed exam → attempt it anytime → get an automatic score with a full marks breakdown → retake it and see how much you improved → share it publicly, climb the leaderboard, and discover similar tests.

> Status: **Phase 6 — Recommendations & board polish** complete · Next: **Phase 7 robust ingestion**
>
> Working today: manual test builder, typed-PDF import for MCQ and fill-in-the-blank papers (Gemini + heuristic fallback), Review Studio, immutable publish, timed attempts with autosave/resume, section timers and JEE-style review controls, advisory integrity signals, instant scoring, answer review, filtered attempt history, previous/best comparisons, weak-topic detection, score trend charts, section/difficulty/topic bar charts, time donuts, strong/weak section plots, profile analytics with filters and activity heatmaps, public/unlisted/private tests, full-text search with typo tolerance, URL-synced filters, share pages with OpenGraph metadata, sitemap/robots, content-rights attestation, reporting, community ratings, version-scoped per-test plus global leaderboards, and similar-test recommendations on results and public test pages.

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
| **Ingestion**  | PDF (typed, later handwritten) → questions + options + answer key | **High** — the moat      |
| **Exam engine**| Server-authoritative timer, autosave, scoring, breakdown          | **Medium** — correctness-critical |
| **Community**  | Public tests, search, filters, leaderboards, recommendations       | **Low** — mostly CRUD and ranking |

**The bet:** everything else is standard SaaS, so the plan protects the risky part. The MVP ships a manual question editor and a typed-PDF import path first, then hardens ingestion against a measurable eval corpus (Phase 7). A perfect parser is never assumed; a human review step is always present.

---

## 2. Product scope

### Delivered (Phases 0–6)

- Email/password sign-in (Google OAuth before public launch).
- Create a test manually **or** import a digital (text-layer) PDF.
- Review and fix parsed questions before publishing.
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
- Report flow and a required content-rights attestation for unlisted and public tests.

### Next (Phase 7)

- Scanned PDFs (OCR), handwritten papers (vision transcription) and two-column reading order.
- Table-aware extraction and embedded image/diagram handling as a dedicated ingestion workstream.
- Answer-key detection improvements, second-model verification and confidence gating before publish.

### v1.0 (Phases 7–9)

- Scanned PDFs (OCR) and **handwritten** papers (vision model transcription).
- Second-model verification pass and confidence gating before publishing.
- Table-aware extraction and embedded image/diagram handling as a dedicated ingestion workstream.
- Automatic figure/diagram cropping.
- AI test generation from a topic list.
- Launch hardening: e2e coverage, rate limits, accessibility, analytics, privacy notice.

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

**A user's first five minutes:** sign up → upload a paper → see questions extracted with confidence badges → fix two answers → publish → start the timer.

---

## 4. Architecture

```
Browser ── Next.js 15 App Router on Vercel (Hobby)
   │
   ├─ Supabase Auth (email + password; Google deferred)
   ├─ Supabase Postgres + RLS ── tests, versions, questions, attempts, answers,
   │                              parse_jobs, leaderboard_entries
   ├─ Supabase Storage ────────── original PDFs in a private bucket
   │
   └─ POST /api/import
         unpdf page-text extraction
         → heuristics (question / option / answer-key detection)
         → Gemini Flash structured JSON (zod-validated; heuristic fallback)
         → parse_jobs progress rows + private storage PDF
         → Review Studio → publish immutable TestVersion

Phase 7+ only: Cloudflare Worker cron (free) → /api/jobs/tick → OCR / vision retries
```

### Stack

| Concern            | Choice                                                        | Why |
| ------------------ | ------------------------------------------------------------- | --- |
| Web framework      | Next.js 15 (App Router, TypeScript, strict)                   | One codebase for UI, API routes and SEO pages |
| Styling            | Tailwind CSS v4 + shadcn-style components                     | Fast, consistent, no runtime CSS |
| Database           | Postgres (Supabase free tier) + Drizzle ORM                   | SQL control for leaderboards and full-text search |
| Auth               | Supabase Auth (email/password + Google)                       | Zero-ops, integrates with RLS |
| File storage       | Supabase Storage with signed URLs                             | Private by default, cheap |
| PDF text           | `unpdf` (server-side page text)                               | Pure JS, no native deps; coordinates and layout come later |
| AI structuring     | Google Gemini Flash **free tier**                             | Free, strong structured JSON and vision (for Phase 7) |
| Validation         | Zod                                                           | The AI output is untrusted input |
| Background work    | None in MVP — inline parsing with streamed progress            | Fewer moving parts; add a queue only when runs get long |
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
scripts         env/DB/auth/import verification scripts
packages/db/sql Hand-written SQL that Drizzle can't express (RLS policies, storage)
```

Packages are consumed as TypeScript source (`transpilePackages` in Next), so there is no build step for `core`/`db`/`ui` yet. That keeps the feedback loop fast; a `tsup` build can be added when packages are published or consumed outside Next.

---

## 5. Free-tier strategy

The project runs at **$0/month** until it proves useful. Every paid dependency has a documented trigger.

| Limit | Reality | Mitigation in this repo |
| ----- | ------- | ----------------------- |
| Supabase free: 500 MB DB, 1 GB storage, project pauses after ~7 days idle | Storage is the first wall | Store extracted JSON, not page images; keep the original PDF only, with cleanup after publish planned; 15 MB upload cap; hash-based dedupe |
| Vercel Hobby: non-commercial, limited cron | Cron is not reliable for jobs | Parsing runs inline in an API route with a 60 s budget; no Vercel Cron dependency |
| Gemini free tier: RPM/RPD limits, inputs may be used to improve Google products | Rate limits and privacy | One structured call per paper, heuristic fallback, explicit disclosure in the upload UI; per-user daily caps and backoff/retry are planned |
| No Redis | Rate limiting needs state | Postgres `rate_limits` table; Upstash free tier if needed |
| Supabase default SMTP: ~2 emails/hour | Signup verification stalls | Email + password with confirmation off during beta; Resend (free 100/day) before public launch |
| No managed job runner (Trigger.dev is paid beyond free) | Long OCR runs can time out | Defer to Phase 7; use a DB queue + free Cloudflare Worker cron then |

**Upgrade triggers**

- DB > 400 MB or storage > 800 MB → Supabase Pro.
- Real traffic or commercial launch → Vercel Pro (or Cloudflare Pages).
- Parsing needs durable retries and progress fan-out → Trigger.dev.
- AI free-tier limits throttle real users → paid Gemini key (still cents per paper).

---

## 6. Data model

All identifiers are UUIDs. Two rules make history trustworthy:

1. **Publishing snapshots a `test_version`.** Editing a published test creates a new version; old attempts keep the old one.
2. **An `attempt` stores its own snapshot** of questions + marking scheme + question order. Results are reproducible even if the source test is edited or deleted.

| Table | Purpose | Key columns |
| ----- | ------- | ----------- |
| `profiles` | Public user data (1:1 with `auth.users`) | `username`, `display_name`, `xp`, `avatar_url` |
| `tests` | Mutable draft + discovery metadata | `owner_id`, `slug`, `visibility`, `status`, `exam_type`, `subject`, `difficulty`, `language`, `tags`, `settings` |
| `test_versions` | Immutable published snapshot | `test_id`, `version`, `marking_scheme`, `settings` |
| `sections` | Optional timed/marks sections | `version_id`, `title`, `order_index`, `duration_minutes` |
| `questions` | Questions attached to a version | `type`, `prompt`, `options` (jsonb), `correct_answer` (jsonb), `explanation`, `topic`, `difficulty`, `marks`, `negative_marks`, `source_page`, `confidence` |
| `attempts` | One user's run at one version | `status`, `started_at`, `ends_at`, `score`, `max_score`, `snapshot`, `integrity_flags` |
| `answers` | Per-question response | `attempt_id`, `question_id`, `response`, `is_correct`, `awarded_marks`, `time_spent_seconds` |
| `attempt_events` | Integrity + lifecycle log | `type`, `payload`, `created_at` |
| `tags` / `test_tags` | Normalised topics for filters and recommendations | `slug`, `kind` |
| `parse_jobs` | Upload → parse pipeline state | `status`, `stage`, `progress`, `extracted`, `error` |
| `leaderboard_entries` | Denormalised best attempt per user/test version | `test_id`, `version_id`, `user_id`, `best_score`, `best_percentage`, `duration_seconds` |
| `test_ratings` | Signed-in community rating for a test | `test_id`, `user_id`, `rating` (1–5) |
| `reports` | Content reports / takedowns | `reason`, `status` |
| `rate_limits` | Free-tier-friendly throttling | `key`, `window_start`, `count` |

**Why `options` is jsonb on `questions`:** options are always read together with their question, never queried independently, and attempts snapshot the whole question anyway. A separate table would add joins and migration churn for no analytical benefit. Tags stay relational because search and recommendations filter on them.

---

## 7. Ingestion pipeline

The parser is a pipeline of *small, inspectable stages*, not one magic prompt.

```
upload
  → validate (PDF signature, 15 MB cap, SHA-256 hash dedupe)
  → store in private bucket `question-papers`
  → text-layer detection per page (unpdf)
      ├─ readable text → page-wise text
      └─ no text layer → clear "typed PDF only" error (Phase 7: OCR / vision)
  → heuristic parse
      (numbered questions, lettered or inline options, answer-key section,
       inline Answer:/Ans: lines, fill-in-the-blank questions without options,
       marks, duration, confidence per question)
  → Gemini Flash structuring → zod-validated JSON
      └─ any failure or low question count → keep the heuristic document
  → normalise answers (choice labels, true/false, numeric, short text)
  → parse_jobs progress + warnings
  → draft test (status `review`) → Review Studio
  → publish immutable TestVersion
```

Current limits, stated plainly: two-column reading order and scanned or
handwritten papers are not solved yet. Embedded PDF images (diagrams, figures,
charts, logos) and tables are **not extracted** by the current text-layer
pipeline; they are tracked as a separate Phase 7 ingestion workstream rather
than mixed into text-parser fixes, and the upload screen warns users about this
limitation. The importer rejects PDFs without a text layer instead of guessing,
and every imported draft carries parser warnings and per-question confidence
badges for human review.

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
  confidence: number;             // 0..1
  sourcePage: number;
};
```

### Review Studio (the real safety net)

- Editable question cards with parser-confidence and source-page badges.
- Add, duplicate, reorder or delete questions; switch question types; edit
  options and the answer key.
- Parser warnings stay visible until the draft is published.
- Publishing is server-validated: at least one section and question, valid
  options, a matching answer key, and valid settings are required.
- Planned: PDF page thumbnails next to cards, merge/split question, and
  diagram crop/upload (Phase 7 auto-crop).

### Measuring the parser (built before hardening it)

A golden corpus of 30–50 PDFs: typed, scanned, handwritten, two-column, with tables and diagrams. Metrics tracked on every prompt change:

- Question extraction **F1**
- **Answer-key accuracy**
- Human **edit rate** per question
- Time from upload to published

Prompt work without a scoreboard is guesswork, so the eval harness lands with the hardening phase, not after it.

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
| 7 | **Robust ingestion** | Scans, handwriting via vision model, two-column/table and image/diagram extraction, verification pass, confidence gating, image crops, eval harness | ≥ 90% answer-key accuracy on typed, ≥ 75% on handwritten; edit rate tracked | 2–3 wk | Planned |
| 8 | **AI test generation** | Topic → generated test with key + explanations, same review flow | "Generate 20 MCQs on photosynthesis, 30 min" works | 1 wk | Planned |
| 9 | **Launch hardening** | e2e, load test, rate limits, moderation, a11y, PWA, analytics, privacy notice | Beta checklist signed off | 2 wk | Planned |

### Milestones

- **M1 — end of Phase 2 (~3 weeks):** demoable "PDF → timed exam → score". The go/no-go moment.
- **M2 — end of Phase 4 (~5–6 weeks):** private product: create, take, retake, track improvement.
- **M3 — end of Phase 6:** public library, search, share pages, version-scoped leaderboards, ratings, recommendations and advanced personal analytics live.
- **M4 — end of Phase 9 (~14–16 weeks):** v1.0: handwriting, AI generation, hardened.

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
├── scripts/                  env check, SQL apply, auth + login verification
├── e2e/                      Playwright specs
├── .github/workflows/ci.yml  typecheck + lint + test + build
├── ROADMAP.md                living task checklist
├── goal.txt                  original product brief
└── README.md
```

---

## 13. Local development

**Prerequisites:** Node.js 22+, npm 11+, Git. (Python 3.12+ only needed for the Phase 7 OCR worker.)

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
| `npm run test:e2e` | Playwright specs (install browsers once with `npx playwright install`) |
| `npm run format` / `format:check` | Prettier |
| `npm run db:generate` | Generate SQL migrations from the Drizzle schema |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run db:setup` | Apply RLS policies, storage bucket and the signup trigger (idempotent) |
| `npm run env:check` | Validate env shapes, ping Auth, the Admin API and Postgres — prints no secrets |
| `npm run verify:auth` | Create/check/delete a temporary user to prove the signup trigger and cascade |
| `npm run verify:login` | Browser test of login → dashboard → sign out (needs `npm run dev` running) |
| `npm run verify:import` | Browser test of typed PDF → import API → parser/Gemini → Review Studio (needs `npm run dev`) |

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
| `GEMINI_API_KEY` | Parsing | server | Google AI Studio key (free tier) |
| `GEMINI_MODEL` | Optional | server | Defaults to `gemini-3.5-flash-lite` |
| `NEXT_PUBLIC_APP_URL` | Links | web | e.g. `http://localhost:3000` |
| `NEXT_PUBLIC_APP_NAME` | UI | web | Defaults to `ExamForge` |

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

Row Level Security policies live in `packages/db/sql/rls.sql` because they are table- and role-level concerns that Drizzle doesn't model. They are applied with `npm run db:setup`, together with `packages/db/sql/auth-trigger.sql` (profile creation + cascade) and `packages/db/sql/phase5-discovery.sql` (trigram extension, search/trigram indexes and idempotent version-scoped leaderboard backfill). All files are idempotent and must be re-checked whenever a table gains a new access path. The Phase 6 migration `0003_shallow_roxanne_simpson.sql` rebuilds the board by `(test_id, version_id, user_id)` and adds `test_ratings`; `rls.sql` includes a self-write/read policy for ratings.

**Data access model:** Supabase's "Grant API access to new tables automatically" is intentionally **disabled**. The browser never queries tables through PostgREST; the Next.js server reads and writes through Drizzle (server-scoped queries) and uses Supabase only for Auth and private object storage. RLS policies are still applied as defense-in-depth in case grants are added later. Question rows with answer keys are therefore never client-readable. `/api/import` uses the service role to store the PDF, then Drizzle for every row write.

---

## 16. Quality gates

- **Unit tests (Vitest):** scoring, negative marking, multi-select partial credit, numeric tolerance, breakdown aggregation, parser heuristics including fill-in-the-blank papers, section windows and deadline boundaries, editor validation, answer normalisation, improvement/regression deltas, per-topic comparisons, weak-topic detection, advanced section/difficulty/profile analytics, activity and topic-difficulty heatmap aggregation, analytics filter parsing, discovery filter parsing and duration/question-count buckets, leaderboard tie/retake ordering and recommendation scoring/exclusions/smoothed ratings.
- **Integration:** RLS policies (a user must not read another user's private test or answers), plus `verify:auth` and `verify:import` scripts that create and clean up temporary users, storage objects and rows. `verify:import` imports both an MCQ paper and a fill-in-the-blank paper, and accepts the heuristic fallback when Gemini is temporarily unavailable.
- **E2E (Playwright):** landing/auth pages, public discovery/leaderboard rendering, and the critical path `create → publish → attempt → retake → compare → analytics → publish publicly → discover → leaderboard`. It covers the submit lock overlay and frozen timer, JEE review controls, mark persistence, comparison deltas, results section/difficulty charts, filtered profile analytics, history filters, similar-test recommendations, community ratings, version-scoped leaderboards after a second publish, public search, dynamic OG images, leaderboard updates after grading and a non-owner report submission. The typed-PDF import path has a dedicated browser script.
- **Parser eval job:** golden corpus metrics (F1, answer-key accuracy, edit rate) tracked per prompt/model change (Phase 7).
- **CI:** `typecheck → lint → test → build` on every push and PR.

No feature is "done" without at least one automated test on its core rule.

---

## 17. Security, integrity and privacy

- **Authorization:** every query goes through RLS or an explicitly scoped server function. Service-role keys stay server-side only.
- **Uploads:** MIME/signature checks, 15 MB cap, SHA-256 dedupe, private storage bucket read only by the server, and a scheduled cleanup of source PDFs after publishing (planned).
- **Exam integrity:** server clock, immutable attempts, answer keys withheld until submission, rate-limited attempt creation (planned).
- **Rate limits:** per-user parse and attempt quotas stored in Postgres, so the free AI tier can't be drained by one account (planned).
- **AI privacy:** parsed content is sent to Google's free Gemini tier, which may use inputs to improve its products. The upload screen discloses this; test owners are told to upload only material they have the right to share.
- **Content rights:** uploads require an ownership attestation; public tests have a report button and a takedown path.
- **PII:** no phone numbers, no ID verification, no payment data in v1.

---

## 18. Decisions log

| Date | Decision | Rationale |
| ---- | -------- | --------- |
| 2026-12-15 | **Repo name: ExamForge** | "Forge a test from a paper" — action-oriented, brandable |
| 2026-12-15 | **Next.js + Supabase + Drizzle, npm workspaces + Turborepo** | One language, free managed Postgres/Auth/Storage, typed SQL |
| 2026-12-15 | **No Trigger.dev in the MVP** | Free-tier only; inline streamed parsing is enough until OCR arrives |
| 2026-12-15 | **Digital PDFs first, handwriting in Phase 7** | Ship the vertical slice fast; don't bet the MVP on vision accuracy |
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

---

## 19. Assumptions

- English-only UI and exam content for v1; the schema and parser tolerate other languages.
- Email + password + Google sign-in; email confirmation disabled during early beta.
- Public tests are indexable by search engines; users attest to having the rights to uploaded material.
- Free-tier AI processing of uploaded papers is acceptable with disclosure.
- The local folder may stay `exam_point`; the canonical project name is **ExamForge**.

---

## 20. Non-goals for v1

- Replacing a real exam authority, proctoring, or certification.
- A marketplace with payouts.
- Mobile-native apps.
- Real-time multiplayer tests.
- Perfect parsing of every layout. The human review step exists on purpose.

---

## License

TBD. The repository is public for development; a license will be chosen before v1.0.
