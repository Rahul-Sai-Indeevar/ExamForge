import "server-only";

import { rankLeaderboard } from "@examforge/core";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { attempts, getDb, leaderboardEntries, profiles, tests } from "@examforge/db";

export interface TestLeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  bestPercentage: number;
  bestScore: number;
  durationSeconds: number;
  attemptCount: number;
  achievedAt: Date;
  isCurrentUser: boolean;
}

export interface TestLeaderboard {
  entries: TestLeaderboardEntry[];
  total: number;
  currentEntry: TestLeaderboardEntry | null;
}

const LEADERBOARD_SCAN_LIMIT = 500;

export async function getTestLeaderboard(
  testId: string,
  versionId: string,
  currentUserId: string | null,
  limit = 50,
): Promise<TestLeaderboard> {
  const db = getDb();
  const rows = await db
    .select({
      userId: leaderboardEntries.userId,
      username: profiles.username,
      displayName: profiles.displayName,
      bestPercentage: leaderboardEntries.bestPercentage,
      bestScore: leaderboardEntries.bestScore,
      durationSeconds: leaderboardEntries.durationSeconds,
      attemptCount: leaderboardEntries.attemptCount,
      achievedAt: leaderboardEntries.achievedAt,
    })
    .from(leaderboardEntries)
    .innerJoin(profiles, eq(profiles.id, leaderboardEntries.userId))
    .innerJoin(tests, eq(tests.id, leaderboardEntries.testId))
    .where(
      and(
        eq(leaderboardEntries.testId, testId),
        eq(leaderboardEntries.versionId, versionId),
        isNull(tests.deletedAt),
      ),
    )
    .orderBy(
      desc(leaderboardEntries.bestPercentage),
      asc(leaderboardEntries.durationSeconds),
      asc(leaderboardEntries.achievedAt),
    )
    .limit(LEADERBOARD_SCAN_LIMIT);

  const ranked = rankLeaderboard(rows).map((row) => ({
    ...row,
    isCurrentUser: currentUserId !== null && row.userId === currentUserId,
  }));

  return {
    entries: ranked.slice(0, limit),
    total: ranked.length,
    currentEntry: currentUserId
      ? (ranked.find((entry) => entry.userId === currentUserId) ?? null)
      : null,
  };
}

export interface TestCommunityStats {
  attemptCount: number;
  participantCount: number;
}

export async function getTestCommunityStats(testId: string): Promise<TestCommunityStats> {
  const db = getDb();
  const [row] = await db
    .select({
      value: count(),
      participants: sql<number>`count(distinct ${attempts.userId})::int`,
    })
    .from(attempts)
    .where(and(eq(attempts.testId, testId), inArray(attempts.status, ["graded", "submitted"])));

  return {
    attemptCount: row?.value ?? 0,
    participantCount: Number(row?.participants ?? 0),
  };
}

export interface GlobalLeaderboardRow {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  xp: number;
  testsCount: number;
  averagePercentage: number;
  isCurrentUser: boolean;
}

export async function getGlobalLeaderboard(
  currentUserId: string | null,
  limit = 50,
): Promise<GlobalLeaderboardRow[]> {
  const db = getDb();
  const result = await db.execute<{
    rank: number;
    user_id: string;
    username: string;
    display_name: string;
    xp: number;
    tests_count: number;
    avg_percentage: number;
  }>(sql`
    with public_entries as (
      select
        le.user_id,
        le.test_id,
        le.best_percentage,
        le.duration_seconds,
        le.achieved_at
      from public.leaderboard_entries le
      join public.tests t on t.id = le.test_id
      where t.visibility = 'public'
        and t.status = 'published'
        and t.deleted_at is null
        and t.rights_attested_at is not null
    ),
    test_best as (
      select user_id, test_id, best_percentage, duration_seconds, achieved_at
      from (
        select
          pe.*,
          row_number() over (
            partition by pe.user_id, pe.test_id
            order by pe.best_percentage desc, pe.duration_seconds asc, pe.achieved_at asc
          ) as version_rank
        from public_entries pe
      ) version_best
      where version_rank = 1
    ),
    public_best as (
      select
        user_id,
        test_id,
        best_percentage,
        duration_seconds,
        achieved_at,
        percent_rank() over (
          partition by test_id
          order by best_percentage desc, duration_seconds asc, achieved_at asc
        ) as percentile_rank
      from test_best
    ),
    stats as (
      select
        user_id,
        count(*)::int as tests_count,
        round(avg(best_percentage)::numeric, 2)::double precision as avg_percentage,
        sum(round(((1 - percentile_rank) * 100)::numeric))::int as xp
      from public_best
      group by user_id
    ),
    ranked as (
      select
        s.*,
        p.username,
        p.display_name,
        rank() over (
          order by s.xp desc, s.avg_percentage desc, s.tests_count desc, p.display_name asc
        ) as rank
      from stats s
      join public.profiles p on p.id = s.user_id
      where s.tests_count >= 3
    )
    select rank, user_id, username, display_name, xp, tests_count, avg_percentage
    from ranked
    order by rank, username asc
    limit ${limit}
  `);

  return Array.from(result).map((row) => ({
    rank: Number(row.rank),
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    xp: Number(row.xp),
    testsCount: Number(row.tests_count),
    averagePercentage: Number(row.avg_percentage),
    isCurrentUser: currentUserId !== null && row.user_id === currentUserId,
  }));
}

export async function getGlobalLeaderboardProgress(userId: string): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({ value: sql<number>`count(distinct ${leaderboardEntries.testId})::int` })
    .from(leaderboardEntries)
    .innerJoin(tests, eq(tests.id, leaderboardEntries.testId))
    .where(
      and(
        eq(leaderboardEntries.userId, userId),
        eq(tests.visibility, "public"),
        eq(tests.status, "published"),
        isNull(tests.deletedAt),
        isNotNull(tests.rightsAttestedAt),
      ),
    );

  return Number(row?.value ?? 0);
}
