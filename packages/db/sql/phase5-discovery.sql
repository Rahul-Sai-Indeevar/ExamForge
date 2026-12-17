-- ---------------------------------------------------------------------------
-- Phase 5 discovery and leaderboard support
-- ---------------------------------------------------------------------------
-- Full-text and typo-tolerant search for the public test library, plus a
-- one-time backfill of the denormalised leaderboard from existing attempts.
-- The file is idempotent so it can be re-applied safely.
-- ---------------------------------------------------------------------------

create extension if not exists pg_trgm;

-- Full-text search over the public test metadata. The same expression is used
-- by the discover query in apps/web/src/lib/discovery/queries.ts.
create index if not exists tests_search_tsv_idx
  on public.tests
  using gin (
    to_tsvector(
      'simple',
      coalesce(title, '') || ' ' ||
      coalesce(description, '') || ' ' ||
      coalesce(exam_type, '') || ' ' ||
      coalesce(subject, '') || ' ' ||
      coalesce(tags::text, '')
    )
  );

-- Trigram indexes keep short and slightly misspelled searches useful.
create index if not exists tests_title_trgm_idx
  on public.tests using gin (title gin_trgm_ops);

create index if not exists tests_subject_trgm_idx
  on public.tests using gin (subject gin_trgm_ops);

create index if not exists tests_exam_type_trgm_idx
  on public.tests using gin (exam_type gin_trgm_ops);

-- Backfill the best attempt per user/test version for attempts graded before
-- the leaderboard was wired into the submit transaction. New grades upsert
-- into this table atomically.
with best_attempts as (
  select
    a.test_id,
    a.version_id,
    a.user_id,
    a.id,
    a.score,
    a.max_score,
    a.duration_seconds,
    coalesce(a.submitted_at, a.updated_at, a.started_at) as achieved_at,
    count(*) over (partition by a.test_id, a.version_id, a.user_id) as attempt_count,
    row_number() over (
      partition by a.test_id, a.version_id, a.user_id
      order by
        (a.score / nullif(a.max_score, 0)) desc nulls last,
        a.duration_seconds asc nulls last,
        coalesce(a.submitted_at, a.updated_at, a.started_at) asc
    ) as ranking
  from public.attempts a
  where a.status in ('graded', 'submitted')
    and a.max_score > 0
)
insert into public.leaderboard_entries (
  test_id,
  version_id,
  user_id,
  attempt_id,
  best_score,
  best_percentage,
  duration_seconds,
  attempt_count,
  achieved_at,
  updated_at
)
select
  test_id,
  version_id,
  user_id,
  id,
  score,
  round(((score / max_score) * 100)::numeric, 2)::double precision,
  coalesce(duration_seconds, 0),
  attempt_count,
  achieved_at,
  now()
from best_attempts
where ranking = 1
on conflict (test_id, version_id, user_id) do nothing;
