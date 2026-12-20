import "server-only";

import { and, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { attempts, getDb, profiles, reports, telemetryEvents, tests } from "@examforge/db";

export interface ModerationReportRow {
  id: string;
  reason: string;
  details: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  testId: string;
  testTitle: string;
  testSlug: string;
  testVisibility: string;
  testStatus: string;
  testDeletedAt: Date | null;
  ownerUsername: string;
  reporterUsername: string;
}

export async function listModerationReports(limit = 100): Promise<ModerationReportRow[]> {
  const db = getDb();
  const reporter = alias(profiles, "reporter");
  const owner = alias(profiles, "owner");

  return db
    .select({
      id: reports.id,
      reason: reports.reason,
      details: reports.details,
      status: reports.status,
      createdAt: reports.createdAt,
      updatedAt: reports.updatedAt,
      testId: tests.id,
      testTitle: tests.title,
      testSlug: tests.slug,
      testVisibility: tests.visibility,
      testStatus: tests.status,
      testDeletedAt: tests.deletedAt,
      ownerUsername: owner.username,
      reporterUsername: reporter.username,
    })
    .from(reports)
    .innerJoin(tests, eq(reports.testId, tests.id))
    .innerJoin(reporter, eq(reports.reporterId, reporter.id))
    .innerJoin(owner, eq(tests.ownerId, owner.id))
    .orderBy(desc(reports.createdAt))
    .limit(limit);
}

export interface FunnelSummaryRow {
  name: string;
  count: number;
}

export interface ErrorSummaryRow {
  id: string;
  name: string;
  path: string | null;
  payload: Record<string, unknown>;
  createdAt: Date;
}

export interface LaunchMetrics {
  profiles: number;
  publicTests: number;
  gradedAttempts: number;
  openReports: number;
  funnel: FunnelSummaryRow[];
  recentErrors: ErrorSummaryRow[];
}

async function scalarCount(query: Promise<Array<{ value: number | string }>>): Promise<number> {
  const rows = await query;
  return Number(rows[0]?.value ?? 0);
}

export async function getLaunchMetrics(): Promise<LaunchMetrics> {
  const db = getDb();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    profileCount,
    publicTestCount,
    gradedAttemptCount,
    openReportCount,
    funnelRows,
    errorRows,
  ] = await Promise.all([
    scalarCount(db.select({ value: count() }).from(profiles)),
    scalarCount(
      db
        .select({ value: count() })
        .from(tests)
        .where(
          and(
            eq(tests.status, "published"),
            eq(tests.visibility, "public"),
            isNull(tests.deletedAt),
          ),
        ),
    ),
    scalarCount(db.select({ value: count() }).from(attempts).where(eq(attempts.status, "graded"))),
    scalarCount(
      db
        .select({ value: count() })
        .from(reports)
        .where(sql`${reports.status} in ('open', 'reviewing')`),
    ),
    db
      .select({ name: telemetryEvents.name, value: count() })
      .from(telemetryEvents)
      .where(and(eq(telemetryEvents.category, "funnel"), gte(telemetryEvents.createdAt, since)))
      .groupBy(telemetryEvents.name)
      .orderBy(desc(count())),
    db
      .select({
        id: telemetryEvents.id,
        name: telemetryEvents.name,
        path: telemetryEvents.path,
        payload: telemetryEvents.payload,
        createdAt: telemetryEvents.createdAt,
      })
      .from(telemetryEvents)
      .where(eq(telemetryEvents.category, "error"))
      .orderBy(desc(telemetryEvents.createdAt))
      .limit(25),
  ]);

  return {
    profiles: profileCount,
    publicTests: publicTestCount,
    gradedAttempts: gradedAttemptCount,
    openReports: openReportCount,
    funnel: funnelRows.map((row) => ({ name: row.name, count: Number(row.value) })),
    recentErrors: errorRows,
  };
}
