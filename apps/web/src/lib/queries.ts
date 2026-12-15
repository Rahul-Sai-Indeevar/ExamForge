import "server-only";

import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { attempts, getDb, profiles, tests } from "@examforge/db";
import { cache } from "react";

export interface ProfileSummary {
  username: string;
  displayName: string;
  xp: number;
}

export const getProfile = cache(async (userId: string): Promise<ProfileSummary | null> => {
  try {
    const db = getDb();
    const [row] = await db
      .select({
        username: profiles.username,
        displayName: profiles.displayName,
        xp: profiles.xp,
      })
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1);

    return row ?? null;
  } catch (error) {
    console.error("Failed to load profile:", error);
    return null;
  }
});

export interface DashboardStats {
  testsCreated: number;
  attemptsTaken: number;
  bestPercentage: number | null;
}

export async function getDashboardStats(userId: string): Promise<DashboardStats | null> {
  try {
    const db = getDb();

    const [[testsRow], [attemptsRow], [bestRow]] = await Promise.all([
      db
        .select({ value: count() })
        .from(tests)
        .where(and(eq(tests.ownerId, userId), isNull(tests.deletedAt))),
      db.select({ value: count() }).from(attempts).where(eq(attempts.userId, userId)),
      db
        .select({
          value: sql<
            number | null
          >`max(case when ${attempts.maxScore} > 0 then (${attempts.score} / ${attempts.maxScore}) * 100 else 0 end)`,
        })
        .from(attempts)
        .where(and(eq(attempts.userId, userId), inArray(attempts.status, ["graded", "submitted"]))),
    ]);

    return {
      testsCreated: testsRow?.value ?? 0,
      attemptsTaken: attemptsRow?.value ?? 0,
      bestPercentage:
        bestRow?.value === null || bestRow?.value === undefined
          ? null
          : Math.round(Number(bestRow.value) * 100) / 100,
    };
  } catch (error) {
    console.error("Failed to load dashboard stats:", error);
    return null;
  }
}
