CREATE TABLE "test_ratings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"test_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"rating" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "test_ratings_rating_check" CHECK ("test_ratings"."rating" between 1 and 5)
);
--> statement-breakpoint
DROP INDEX "leaderboard_test_user_key";--> statement-breakpoint
DROP INDEX "leaderboard_ranking_idx";--> statement-breakpoint

-- The denormalised board can be rebuilt entirely from immutable attempts.
-- Clearing it first lets the NOT NULL version column be added safely even on
-- a populated database, then the board is re-seeded per test version below.
DELETE FROM "leaderboard_entries";--> statement-breakpoint
ALTER TABLE "leaderboard_entries" ADD COLUMN "version_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "test_ratings" ADD CONSTRAINT "test_ratings_test_id_tests_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."tests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_ratings" ADD CONSTRAINT "test_ratings_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "test_ratings_test_user_key" ON "test_ratings" USING btree ("test_id","user_id");--> statement-breakpoint
CREATE INDEX "test_ratings_test_idx" ON "test_ratings" USING btree ("test_id");--> statement-breakpoint
ALTER TABLE "leaderboard_entries" ADD CONSTRAINT "leaderboard_entries_version_id_test_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."test_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "leaderboard_test_version_user_key" ON "leaderboard_entries" USING btree ("test_id","version_id","user_id");--> statement-breakpoint
CREATE INDEX "leaderboard_ranking_idx" ON "leaderboard_entries" USING btree ("test_id","version_id","best_percentage","duration_seconds");--> statement-breakpoint

WITH ranked_attempts AS (
  SELECT
    a.test_id,
    a.version_id,
    a.user_id,
    a.id,
    a.score,
    a.max_score,
    a.duration_seconds,
    coalesce(a.submitted_at, a.updated_at, a.started_at) AS achieved_at,
    count(*) OVER (PARTITION BY a.test_id, a.version_id, a.user_id) AS attempt_count,
    row_number() OVER (
      PARTITION BY a.test_id, a.version_id, a.user_id
      ORDER BY
        (a.score / nullif(a.max_score, 0)) DESC NULLS LAST,
        a.duration_seconds ASC NULLS LAST,
        coalesce(a.submitted_at, a.updated_at, a.started_at) ASC
    ) AS ranking
  FROM public.attempts a
  WHERE a.status IN ('graded', 'submitted')
    AND a.max_score > 0
)
INSERT INTO public.leaderboard_entries (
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
SELECT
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
FROM ranked_attempts
WHERE ranking = 1;