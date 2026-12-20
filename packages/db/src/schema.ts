import type {
  AiGenerationMetadata,
  AnswerValue,
  AttemptSnapshot,
  MarkingScheme,
  ParsedDocument,
  QuestionOption,
  QuestionType,
  TestSettings,
} from "@examforge/core";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/* -------------------------------------------------------------------------- */
/* Enums                                                                       */
/* -------------------------------------------------------------------------- */

export const visibilityEnum = pgEnum("test_visibility", ["private", "unlisted", "public"]);

export const testStatusEnum = pgEnum("test_status", [
  "draft",
  "processing",
  "review",
  "published",
  "archived",
]);

export const questionTypeEnum = pgEnum("question_type", [
  "single_choice",
  "multi_choice",
  "true_false",
  "numeric",
  "short_answer",
]);

export const attemptStatusEnum = pgEnum("attempt_status", [
  "in_progress",
  "submitted",
  "graded",
  "expired",
  "abandoned",
]);

export const parseStatusEnum = pgEnum("parse_status", [
  "queued",
  "extracting",
  "structuring",
  "validating",
  "ready",
  "failed",
]);

export const reportStatusEnum = pgEnum("report_status", [
  "open",
  "reviewing",
  "resolved",
  "dismissed",
]);

/* -------------------------------------------------------------------------- */
/* Identity                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Public profile, 1:1 with Supabase `auth.users`.
 * Rows are created by a trigger on signup (applied in Phase 1).
 */
export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").primaryKey(),
    username: varchar("username", { length: 40 }).notNull(),
    displayName: varchar("display_name", { length: 80 }).notNull(),
    avatarUrl: text("avatar_url"),
    bio: text("bio"),
    xp: integer("xp").notNull().default(0),
    testsTaken: integer("tests_taken").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("profiles_username_key").on(table.username)],
);

/* -------------------------------------------------------------------------- */
/* Tests, versions, questions                                                  */
/* -------------------------------------------------------------------------- */

export const tests = pgTable(
  "tests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 140 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    examType: varchar("exam_type", { length: 60 }),
    subject: varchar("subject", { length: 60 }),
    language: varchar("language", { length: 12 }).notNull().default("en"),
    difficulty: varchar("difficulty", { length: 12 }).notNull().default("medium"),
    tags: jsonb("tags")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    visibility: visibilityEnum("visibility").notNull().default("private"),
    status: testStatusEnum("status").notNull().default("draft"),
    settings: jsonb("settings")
      .$type<TestSettings>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    rightsAttestedAt: timestamp("rights_attested_at", { withTimezone: true }),
    aiGenerated: boolean("ai_generated").notNull().default(false),
    aiGenerationMeta: jsonb("ai_generation_meta").$type<AiGenerationMetadata | null>(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("tests_slug_key").on(table.slug),
    index("tests_owner_idx").on(table.ownerId),
    index("tests_discovery_idx").on(table.visibility, table.status, table.examType, table.subject),
  ],
);

/**
 * Immutable published snapshot. Editing a published test creates a new
 * version; attempts always point at the version they were taken against.
 */
export const testVersions = pgTable(
  "test_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(1),
    title: varchar("title", { length: 200 }).notNull(),
    markingScheme: jsonb("marking_scheme")
      .$type<MarkingScheme>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    settings: jsonb("settings")
      .$type<TestSettings>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("test_versions_test_version_key").on(table.testId, table.version)],
);

export const sections = pgTable(
  "sections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => testVersions.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 120 }).notNull(),
    instructions: text("instructions"),
    orderIndex: integer("order_index").notNull().default(0),
    durationMinutes: integer("duration_minutes"),
    marksPerQuestion: doublePrecision("marks_per_question"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sections_version_idx").on(table.versionId, table.orderIndex)],
);

/**
 * `options` and `correctAnswer` are jsonb deliberately: they are always read
 * with their question and every attempt snapshots the whole question.
 */
export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => testVersions.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id").references(() => sections.id, { onDelete: "set null" }),
    orderIndex: integer("order_index").notNull().default(0),
    type: questionTypeEnum("type").notNull().default("single_choice"),
    prompt: text("prompt").notNull(),
    options: jsonb("options")
      .$type<QuestionOption[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    correctAnswer: jsonb("correct_answer").$type<AnswerValue>().notNull(),
    explanation: text("explanation"),
    topic: varchar("topic", { length: 80 }),
    difficulty: varchar("difficulty", { length: 12 }).notNull().default("medium"),
    marks: doublePrecision("marks").notNull().default(1),
    negativeMarks: doublePrecision("negative_marks").notNull().default(0),
    tolerance: doublePrecision("tolerance").notNull().default(0),
    imageUrl: text("image_url"),
    sourcePage: integer("source_page"),
    confidence: doublePrecision("confidence"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("questions_version_idx").on(table.versionId, table.orderIndex)],
);

/** Raw `question_type` is used by Drizzle for the enum name; keep a TS alias. */
export type DbQuestionType = QuestionType;

/* -------------------------------------------------------------------------- */
/* Attempts                                                                    */
/* -------------------------------------------------------------------------- */

export const attemptStatuses = attemptStatusEnum;

export const attempts = pgTable(
  "attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    versionId: uuid("version_id")
      .notNull()
      .references(() => testVersions.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    status: attemptStatusEnum("status").notNull().default("in_progress"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    score: doublePrecision("score").notNull().default(0),
    maxScore: doublePrecision("max_score").notNull().default(0),
    correctCount: integer("correct_count").notNull().default(0),
    wrongCount: integer("wrong_count").notNull().default(0),
    unansweredCount: integer("unanswered_count").notNull().default(0),
    durationSeconds: integer("duration_seconds"),
    questionOrder: jsonb("question_order")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    snapshot: jsonb("snapshot").$type<AttemptSnapshot>(),
    integrityFlags: jsonb("integrity_flags")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("attempts_user_test_idx").on(table.userId, table.testId),
    index("attempts_version_idx").on(table.versionId),
    index("attempts_status_ends_idx").on(table.status, table.endsAt),
  ],
);

/**
 * `questionId` intentionally has no FK: attempts must survive deletion of the
 * source version, and the snapshot holds everything needed to re-grade.
 */
export const answers = pgTable(
  "answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    questionId: uuid("question_id").notNull(),
    response: jsonb("response").$type<AnswerValue | null>(),
    isCorrect: boolean("is_correct"),
    awardedMarks: doublePrecision("awarded_marks"),
    timeSpentSeconds: integer("time_spent_seconds").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("answers_attempt_question_key").on(table.attemptId, table.questionId)],
);

export const attemptEvents = pgTable(
  "attempt_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 40 }).notNull(),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("attempt_events_attempt_idx").on(table.attemptId, table.createdAt)],
);

/* -------------------------------------------------------------------------- */
/* Discovery                                                                   */
/* -------------------------------------------------------------------------- */

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: varchar("slug", { length: 80 }).notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    kind: varchar("kind", { length: 24 }).notNull().default("topic"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("tags_slug_key").on(table.slug)],
);

export const testTags = pgTable(
  "test_tags",
  {
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.testId, table.tagId] }),
    index("test_tags_tag_idx").on(table.tagId),
  ],
);

export const leaderboardEntries = pgTable(
  "leaderboard_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    versionId: uuid("version_id")
      .notNull()
      .references(() => testVersions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    attemptId: uuid("attempt_id").references(() => attempts.id, { onDelete: "set null" }),
    bestScore: doublePrecision("best_score").notNull().default(0),
    bestPercentage: doublePrecision("best_percentage").notNull().default(0),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    attemptCount: integer("attempt_count").notNull().default(1),
    achievedAt: timestamp("achieved_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("leaderboard_test_version_user_key").on(
      table.testId,
      table.versionId,
      table.userId,
    ),
    index("leaderboard_ranking_idx").on(
      table.testId,
      table.versionId,
      table.bestPercentage,
      table.durationSeconds,
    ),
  ],
);

export const testRatings = pgTable(
  "test_ratings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("test_ratings_test_user_key").on(table.testId, table.userId),
    index("test_ratings_test_idx").on(table.testId),
    check("test_ratings_rating_check", sql`${table.rating} between 1 and 5`),
  ],
);

/* -------------------------------------------------------------------------- */
/* Ingestion                                                                   */
/* -------------------------------------------------------------------------- */

export const parseJobs = pgTable(
  "parse_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    testId: uuid("test_id").references(() => tests.id, { onDelete: "set null" }),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    filePath: text("file_path").notNull(),
    fileHash: varchar("file_hash", { length: 64 }).notNull(),
    status: parseStatusEnum("status").notNull().default("queued"),
    stage: varchar("stage", { length: 60 }).notNull().default("uploaded"),
    progress: integer("progress").notNull().default(0),
    pageCount: integer("page_count"),
    extracted: jsonb("extracted").$type<ParsedDocument | null>(),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedBy: varchar("locked_by", { length: 80 }),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).defaultNow(),
    metrics: jsonb("metrics").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("parse_jobs_user_idx").on(table.userId, table.createdAt),
    index("parse_jobs_hash_idx").on(table.fileHash),
    index("parse_jobs_status_idx").on(table.status),
    index("parse_jobs_queue_idx").on(table.status, table.nextAttemptAt, table.createdAt),
  ],
);

/* -------------------------------------------------------------------------- */
/* Safety and limits                                                           */
/* -------------------------------------------------------------------------- */

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    reason: varchar("reason", { length: 40 }).notNull(),
    details: text("details"),
    status: reportStatusEnum("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("reports_status_idx").on(table.status, table.createdAt)],
);

/** Postgres-backed throttling so the app needs no Redis in the free tier. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: varchar("key", { length: 160 }).primaryKey(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("rate_limits_window_idx").on(table.windowStart)],
);

/**
 * Lightweight first-party funnel and error events. Server-only and never
 * exposed through client RLS policies so operational telemetry stays private.
 */
export const telemetryEvents = pgTable(
  "telemetry_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    category: varchar("category", { length: 24 }).notNull().default("funnel"),
    name: varchar("name", { length: 80 }).notNull(),
    userId: uuid("user_id").references(() => profiles.id, { onDelete: "set null" }),
    path: varchar("path", { length: 200 }),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("telemetry_category_name_created_idx").on(table.category, table.name, table.createdAt),
    index("telemetry_created_idx").on(table.createdAt),
  ],
);
