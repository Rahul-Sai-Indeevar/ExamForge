-- ---------------------------------------------------------------------------
-- ExamForge Row Level Security baseline (Phase 1)
-- ---------------------------------------------------------------------------
-- Model:
--   * Users own their tests, attempts and uploads.
--   * Public/unlisted published tests are readable by everyone.
--   * Question rows contain answer keys, so they are NEVER readable by clients
--     directly. Public exam delivery goes through server code (Drizzle /
--     service role) which strips correct answers.
--
-- This file is idempotent: existing policies on these tables are dropped and
-- recreated so it can be applied after every migration.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.tests enable row level security;
alter table public.test_versions enable row level security;
alter table public.sections enable row level security;
alter table public.questions enable row level security;
alter table public.attempts enable row level security;
alter table public.answers enable row level security;
alter table public.attempt_events enable row level security;
alter table public.tags enable row level security;
alter table public.test_tags enable row level security;
alter table public.parse_jobs enable row level security;
alter table public.leaderboard_entries enable row level security;
alter table public.test_ratings enable row level security;
alter table public.reports enable row level security;
alter table public.rate_limits enable row level security;
alter table public.telemetry_events enable row level security;

do $$
declare
  existing record;
begin
  for existing in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'profiles', 'tests', 'test_versions', 'sections', 'questions', 'attempts',
        'answers', 'attempt_events', 'tags', 'test_tags', 'parse_jobs',
        'leaderboard_entries', 'test_ratings', 'reports', 'rate_limits', 'telemetry_events'
      )
  loop
    execute format('drop policy if exists %I on public.%I', existing.policyname, existing.tablename);
  end loop;
end $$;


-- Profiles -------------------------------------------------------------------
create policy "profiles_public_read" on public.profiles
  for select using (true);

create policy "profiles_self_update" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Tests ----------------------------------------------------------------------
create policy "tests_owner_all" on public.tests
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "tests_public_read" on public.tests
  for select using (
    visibility in ('public', 'unlisted')
    and status = 'published'
    and deleted_at is null
  );

-- Versions, sections: readable only when the parent test is visible to the user.
create policy "test_versions_owner_all" on public.test_versions
  for all using (
    exists (select 1 from public.tests t where t.id = test_id and t.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.tests t where t.id = test_id and t.owner_id = auth.uid())
  );

create policy "test_versions_public_read" on public.test_versions
  for select using (
    published_at is not null
    and exists (
      select 1 from public.tests t
      where t.id = test_id
        and t.visibility in ('public', 'unlisted')
        and t.status = 'published'
        and t.deleted_at is null
    )
  );

create policy "sections_owner_all" on public.sections
  for all using (
    exists (
      select 1 from public.test_versions v
      join public.tests t on t.id = v.test_id
      where v.id = version_id and t.owner_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.test_versions v
      join public.tests t on t.id = v.test_id
      where v.id = version_id and t.owner_id = auth.uid()
    )
  );

create policy "sections_public_read" on public.sections
  for select using (
    exists (
      select 1 from public.test_versions v
      join public.tests t on t.id = v.test_id
      where v.id = version_id
        and v.published_at is not null
        and t.visibility in ('public', 'unlisted')
        and t.status = 'published'
        and t.deleted_at is null
    )
  );

-- Questions: owner only (answer keys live here).
create policy "questions_owner_all" on public.questions
  for all using (
    exists (
      select 1 from public.test_versions v
      join public.tests t on t.id = v.test_id
      where v.id = version_id and t.owner_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.test_versions v
      join public.tests t on t.id = v.test_id
      where v.id = version_id and t.owner_id = auth.uid()
    )
  );

-- Attempts: own attempts; test owners may read aggregate attempts on their tests.
create policy "attempts_owner_read" on public.attempts
  for select using (
    auth.uid() = user_id
    or exists (select 1 from public.tests t where t.id = test_id and t.owner_id = auth.uid())
  );

create policy "attempts_self_insert" on public.attempts
  for insert with check (auth.uid() = user_id);

create policy "attempts_self_update" on public.attempts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Answers and events follow attempt ownership.
create policy "answers_attempt_owner" on public.answers
  for all using (
    exists (select 1 from public.attempts a where a.id = attempt_id and a.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.attempts a where a.id = attempt_id and a.user_id = auth.uid())
  );

create policy "attempt_events_attempt_owner" on public.attempt_events
  for all using (
    exists (select 1 from public.attempts a where a.id = attempt_id and a.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.attempts a where a.id = attempt_id and a.user_id = auth.uid())
  );

-- Tags -----------------------------------------------------------------------
create policy "tags_public_read" on public.tags
  for select using (true);

create policy "test_tags_public_read" on public.test_tags
  for select using (
    exists (
      select 1 from public.tests t
      where t.id = test_id
        and t.visibility in ('public', 'unlisted')
        and t.status = 'published'
        and t.deleted_at is null
    )
  );

create policy "test_tags_owner_all" on public.test_tags
  for all using (
    exists (select 1 from public.tests t where t.id = test_id and t.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.tests t where t.id = test_id and t.owner_id = auth.uid())
  );

-- Ingestion ------------------------------------------------------------------
create policy "parse_jobs_owner_all" on public.parse_jobs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Leaderboards are public read; writes happen with the service role.
create policy "leaderboard_public_read" on public.leaderboard_entries
  for select using (true);

-- Ratings are public read; a signed-in user can only change their own row.
create policy "test_ratings_public_read" on public.test_ratings
  for select using (true);

create policy "test_ratings_self_write" on public.test_ratings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Reports --------------------------------------------------------------------
create policy "reports_self_insert" on public.reports
  for insert with check (auth.uid() = reporter_id);

create policy "reports_self_read" on public.reports
  for select using (auth.uid() = reporter_id);

-- Rate limits and telemetry are server-only; no client policies are created on purpose.
