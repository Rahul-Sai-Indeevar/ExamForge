# Changelog

All notable changes to ExamForge are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and releases use [Semantic Versioning](https://semver.org/).

## [0.9.0-beta.1] - 2026-12-21

First tagged beta. This release includes the Phase 0–9 application and the Phase 9 launch-hardening deployment at <https://exam-forge-swart.vercel.app>.

### Added

- Password recovery with safe redirects: `/forgot-password`, `/reset-password`, reset callback handling and non-enumerating responses.
- Beta legal and policy pages: `/privacy`, `/terms` and `/content-policy`, including AI-processing, content-rights and takedown guidance.
- Moderation workflow with report handling, admin takedown and an allowlisted `/dashboard/admin` queue.
- First-party `telemetry_events` analytics and error capture with an admin funnel/error view.
- PWA manifest, icons, conservative navigation-only service worker and offline shell.
- Offline answer backup and retry in the exam runner, plus connection-state feedback.
- Accessible skip link, main landmarks and an accessible submit dialog with focus trapping and Escape handling.
- Playwright critical-path CI on a production build, a dependency-free public-route load smoke test, and a launch/backup/restore runbook.
- PolyForm Noncommercial 1.0.0 source-available license and this changelog.

### Changed

- Expanded Postgres-backed fixed-window rate limits across auth, imports, uploads, reports, ratings, attempts, draft save/publish, generation and client telemetry.
- Hardened production configuration, auth redirects, deployment checks and the private-beta launch checklist.
- Documented the remaining account-holder setup: Resend/SMTP email delivery, `ADMIN_EMAILS`, a fresh backup and a restore drill.

### Security

- Server-only telemetry and admin data with RLS policies; moderation actions produce audit events.
- Content-rights attestation, reporting and takedown paths for public tests.
- Unauthenticated cron ticks are rejected; the Cloudflare Worker requires the matching `CRON_SECRET`.
- Production probe users, tests, storage objects, jobs and quota rows were removed after smoke verification.

### Known limitations

- Password-reset and confirmation email delivery requires Supabase custom SMTP with Resend or another provider; it is not configured in this release.
- Admin access requires `ADMIN_EMAILS` to be set in Vercel; no temporary admin account is included.
- A fresh backup/restore drill and private-beta sign-off remain account-holder actions.
- Supabase Free projects can pause after inactivity, and Vercel Hobby functions are capped at 60 seconds.

[0.9.0-beta.1]: https://github.com/Rahul-Sai-Indeevar/ExamForge/releases/tag/v0.9.0-beta.1
