import "server-only";

import { count, eq, isNull, and } from "drizzle-orm";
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
}

export async function getDashboardStats(userId: string): Promise<DashboardStats | null> {
  try {
    const db = getDb();

    const [[testsRow], [attemptsRow]] = await Promise.all([
      db
        .select({ value: count() })
        .from(tests)
        .where(and(eq(tests.ownerId, userId), isNull(tests.deletedAt))),
      db.select({ value: count() }).from(attempts).where(eq(attempts.userId, userId)),
    ]);

    return {
      testsCreated: testsRow?.value ?? 0,
      attemptsTaken: attemptsRow?.value ?? 0,
    };
  } catch (error) {
    console.error("Failed to load dashboard stats:", error);
    return null;
  }
}
