import "server-only";

import {
  DEFAULT_TEST_SETTINGS,
  round2,
  slugify,
  type AiGenerationMetadata,
  type MarkingScheme,
  type ParsedDocument,
  type QuestionOption,
  type TestSettings,
} from "@examforge/core";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { getDb, questions, sections, testVersions, tests } from "@examforge/db";
import type { GeneratedTestDocument } from "../generation/normalize";
import type { EditorQuestion, EditorTestInput } from "../test-schema";

export interface CreatedTest {
  testId: string;
  versionId: string;
}

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

function cleanOptional(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function computeMarkingScheme(settings: TestSettings, questions: EditorQuestion[]): MarkingScheme {
  return {
    totalMarks: round2(questions.reduce((sum, question) => sum + question.marks, 0)),
    marksPerCorrect: 1,
    negativeMarksPerWrong: settings.negativeMarking ? settings.negativeMarksPerWrong : 0,
    partialCreditMultiSelect: false,
    numericTolerance: 0,
  };
}

async function allocateSlug(tx: Tx, title: string) {
  const base = slugify(title, "test").slice(0, 120);

  for (let index = 0; index < 6; index += 1) {
    const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 6);
    const candidate = `${base}-${suffix}`;
    const [existing] = await tx
      .select({ id: tests.id })
      .from(tests)
      .where(eq(tests.slug, candidate))
      .limit(1);

    if (!existing) return candidate;
  }

  throw new Error("Could not allocate a unique test slug.");
}

async function writeContent(
  tx: Tx,
  versionId: string,
  input: EditorTestInput,
  settings: TestSettings,
) {
  await tx.delete(questions).where(eq(questions.versionId, versionId));
  await tx.delete(sections).where(eq(sections.versionId, versionId));

  const sectionIdByKey = new Map<string, string>();

  for (const [index, section] of input.sections.entries()) {
    const [row] = await tx
      .insert(sections)
      .values({
        versionId,
        title: section.title,
        instructions: cleanOptional(section.instructions),
        orderIndex: index,
        durationMinutes: section.durationMinutes ?? null,
      })
      .returning({ id: sections.id });

    if (row) sectionIdByKey.set(section.key, row.id);
  }

  if (input.questions.length > 0) {
    await tx.insert(questions).values(
      input.questions.map((question, index) => ({
        versionId,
        sectionId: sectionIdByKey.get(question.sectionKey) ?? null,
        orderIndex: index,
        type: question.type,
        prompt: question.prompt,
        options: question.options as QuestionOption[],
        correctAnswer: question.correctAnswer,
        explanation: cleanOptional(question.explanation),
        topic: cleanOptional(question.topic),
        difficulty: question.difficulty,
        marks: question.marks,
        negativeMarks: settings.negativeMarking
          ? question.negativeMarks > 0
            ? question.negativeMarks
            : settings.negativeMarksPerWrong
          : 0,
        tolerance: 0,
        imageUrl: cleanOptional(question.imageUrl),
        sourcePage: question.sourcePage ?? null,
        confidence: question.confidence ?? null,
      })),
    );
  }

  await tx
    .update(testVersions)
    .set({
      title: input.title,
      markingScheme: computeMarkingScheme(settings, input.questions),
      settings,
    })
    .where(eq(testVersions.id, versionId));
}

async function insertTestShell(
  tx: Tx,
  userId: string,
  input: EditorTestInput,
  options: {
    status?: "draft" | "review";
    aiGenerated?: boolean;
    aiMetadata?: AiGenerationMetadata | null;
  } = {},
): Promise<CreatedTest> {
  const slug = await allocateSlug(tx, input.title);

  const [testRow] = await tx
    .insert(tests)
    .values({
      ownerId: userId,
      slug,
      title: input.title,
      description: cleanOptional(input.description),
      examType: cleanOptional(input.examType),
      subject: cleanOptional(input.subject),
      difficulty: input.difficulty,
      visibility: input.visibility,
      rightsAttestedAt: input.visibility !== "private" && input.rightsAttested ? new Date() : null,
      tags: input.tags,
      status: options.status ?? "draft",
      settings: input.settings,
      aiGenerated: options.aiGenerated ?? false,
      aiGenerationMeta: options.aiMetadata ?? null,
    })
    .returning({ id: tests.id });

  if (!testRow) throw new Error("Could not create the test.");

  const [versionRow] = await tx
    .insert(testVersions)
    .values({
      testId: testRow.id,
      version: 1,
      title: input.title,
      markingScheme: computeMarkingScheme(input.settings, input.questions),
      settings: input.settings,
    })
    .returning({ id: testVersions.id });

  if (!versionRow) throw new Error("Could not create the first test version.");

  await writeContent(tx, versionRow.id, input, input.settings);

  return { testId: testRow.id, versionId: versionRow.id };
}

export async function createTestFromEditorInput(
  userId: string,
  input: EditorTestInput,
): Promise<CreatedTest> {
  const db = getDb();
  return db.transaction(async (tx) => insertTestShell(tx, userId, input));
}

export async function saveDraftContent(
  testId: string,
  versionId: string,
  input: EditorTestInput,
): Promise<{ savedAt: Date }> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [version] = await tx
      .select({ id: testVersions.id, testId: testVersions.testId })
      .from(testVersions)
      .where(and(eq(testVersions.id, versionId), isNull(testVersions.publishedAt)))
      .limit(1);

    if (!version || version.testId !== testId) {
      throw new Error("No editable draft version found for this test.");
    }

    await tx
      .update(tests)
      .set({
        title: input.title,
        description: cleanOptional(input.description),
        examType: cleanOptional(input.examType),
        subject: cleanOptional(input.subject),
        difficulty: input.difficulty,
        visibility: input.visibility,
        rightsAttestedAt:
          input.visibility !== "private" && input.rightsAttested ? new Date() : null,
        tags: input.tags,
        settings: input.settings,
        updatedAt: new Date(),
      })
      .where(eq(tests.id, testId));

    await writeContent(tx, versionId, input, input.settings);

    return { savedAt: new Date() };
  });
}

export async function cloneVersionToDraft(
  testId: string,
  userId: string,
): Promise<{ versionId: string }> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [test] = await tx
      .select({ ownerId: tests.ownerId })
      .from(tests)
      .where(and(eq(tests.id, testId), isNull(tests.deletedAt)))
      .limit(1);

    if (!test || test.ownerId !== userId) throw new Error("Test not found.");

    // One editable draft per test: reuse it instead of stacking versions.
    const [existingDraft] = await tx
      .select({ id: testVersions.id })
      .from(testVersions)
      .where(and(eq(testVersions.testId, testId), isNull(testVersions.publishedAt)))
      .orderBy(desc(testVersions.version))
      .limit(1);

    if (existingDraft) return { versionId: existingDraft.id };

    const [latest] = await tx
      .select()
      .from(testVersions)
      .where(and(eq(testVersions.testId, testId), isNotNull(testVersions.publishedAt)))
      .orderBy(desc(testVersions.version))
      .limit(1);

    if (!latest) throw new Error("Publish this test before creating a new version.");

    const sectionRows = await tx.select().from(sections).where(eq(sections.versionId, latest.id));

    const allVersions = await tx
      .select({ version: testVersions.version })
      .from(testVersions)
      .where(eq(testVersions.testId, testId));
    const nextVersion = Math.max(...allVersions.map((row) => row.version)) + 1;

    const [versionRow] = await tx
      .insert(testVersions)
      .values({
        testId,
        version: nextVersion,
        title: latest.title,
        markingScheme: latest.markingScheme,
        settings: latest.settings,
      })
      .returning({ id: testVersions.id });

    if (!versionRow) throw new Error("Could not create a new draft version.");

    const sectionIdMap = new Map<string, string>();

    for (const section of sectionRows) {
      const [inserted] = await tx
        .insert(sections)
        .values({
          versionId: versionRow.id,
          title: section.title,
          instructions: section.instructions,
          orderIndex: section.orderIndex,
          durationMinutes: section.durationMinutes,
          marksPerQuestion: section.marksPerQuestion,
        })
        .returning({ id: sections.id });

      if (inserted) sectionIdMap.set(section.id, inserted.id);
    }

    const questionRows = await tx
      .select()
      .from(questions)
      .where(eq(questions.versionId, latest.id));

    if (questionRows.length > 0) {
      await tx.insert(questions).values(
        questionRows.map((question) => ({
          versionId: versionRow.id,
          sectionId: question.sectionId ? (sectionIdMap.get(question.sectionId) ?? null) : null,
          orderIndex: question.orderIndex,
          type: question.type,
          prompt: question.prompt,
          options: question.options,
          correctAnswer: question.correctAnswer,
          explanation: question.explanation,
          topic: question.topic,
          difficulty: question.difficulty,
          marks: question.marks,
          negativeMarks: question.negativeMarks,
          tolerance: question.tolerance,
          imageUrl: question.imageUrl,
          sourcePage: question.sourcePage,
          confidence: question.confidence,
        })),
      );
    }

    await tx.update(tests).set({ updatedAt: new Date() }).where(eq(tests.id, testId));

    return { versionId: versionRow.id };
  });
}

export async function publishDraftVersion(
  testId: string,
  versionId: string,
): Promise<{ publishedAt: Date }> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [version] = await tx
      .select({ id: testVersions.id, testId: testVersions.testId })
      .from(testVersions)
      .where(and(eq(testVersions.id, versionId), isNull(testVersions.publishedAt)))
      .limit(1);

    if (!version || version.testId !== testId) {
      throw new Error("This version is already published.");
    }

    const publishedAt = new Date();

    await tx.update(testVersions).set({ publishedAt }).where(eq(testVersions.id, versionId));

    await tx
      .update(tests)
      .set({
        status: "published",
        publishedAt,
        updatedAt: publishedAt,
      })
      .where(eq(tests.id, testId));

    return { publishedAt };
  });
}

export async function softDeleteTest(testId: string, userId: string): Promise<void> {
  const db = getDb();
  await db
    .update(tests)
    .set({ deletedAt: new Date(), status: "archived", updatedAt: new Date() })
    .where(and(eq(tests.id, testId), eq(tests.ownerId, userId)));
}

export interface ParsedImportMeta {
  fileName: string;
  fallbackTitle?: string;
  defaultDurationMinutes?: number;
}

function normaliseParsedAnswer(question: ParsedDocument["questions"][number]) {
  if (Array.isArray(question.correctAnswer)) {
    return question.correctAnswer.map((label) => String(label).toUpperCase());
  }
  if (typeof question.correctAnswer === "string" && question.correctAnswer.trim()) {
    return question.type === "single_choice" || question.type === "multi_choice"
      ? question.correctAnswer.toUpperCase()
      : question.correctAnswer.trim();
  }
  return question.correctAnswer;
}

function normaliseTrueFalseAnswer(question: ParsedDocument["questions"][number]): string {
  const raw = Array.isArray(question.correctAnswer)
    ? (question.correctAnswer[0] ?? "")
    : String(question.correctAnswer ?? "");
  const answer = raw.trim().toLowerCase();
  if (!answer) return "";

  const options = question.options;
  const byLabel = options.findIndex((option) => option.label.trim().toLowerCase() === answer);
  if (byLabel === 0) return "true";
  if (byLabel === 1) return "false";

  const byText = options.findIndex((option) => option.text.trim().toLowerCase() === answer);
  if (byText === 0) return "true";
  if (byText === 1) return "false";

  if (/^t(rue)?$/.test(answer)) return "true";
  if (/^f(alse)?$/.test(answer)) return "false";
  return "";
}

/**
 * Create a review-ready test from a parsed document. Content is intentionally
 * persisted without editor validation so the user can fix problems in the
 * Review Studio before publishing.
 */
export async function createTestFromParsedDocument(
  userId: string,
  document: ParsedDocument,
  meta: ParsedImportMeta,
): Promise<CreatedTest> {
  const title =
    document.title?.trim() ||
    meta.fallbackTitle?.trim() ||
    meta.fileName.replace(/\.pdf$/i, "").slice(0, 120) ||
    "Imported test";

  const settings: TestSettings = {
    ...DEFAULT_TEST_SETTINGS,
    durationMinutes: document.durationMinutes ?? meta.defaultDurationMinutes ?? 60,
  };

  const input: EditorTestInput = {
    title,
    description: "",
    examType: document.examType ?? "",
    subject: document.subject ?? "",
    difficulty: "medium",
    visibility: "private",
    rightsAttested: false,
    tags: [],
    settings,
    sections: [
      {
        key: "imported",
        title: "Questions",
        instructions: "",
        durationMinutes: null,
      },
    ],
    questions: document.questions.map((question, index) => ({
      key: `imported-${index}`,
      sectionKey: "imported",
      type: question.type,
      prompt: question.prompt.trim() || `Question ${question.number}`,
      options:
        question.type === "true_false"
          ? [
              { label: "true", text: "True" },
              { label: "false", text: "False" },
            ]
          : question.options.map((option) => ({
              label: option.label.toUpperCase(),
              text: option.text,
            })),
      correctAnswer:
        question.type === "true_false"
          ? normaliseTrueFalseAnswer(question)
          : normaliseParsedAnswer(question),
      explanation: question.explanation ?? "",
      topic: question.topic ?? "",
      difficulty: question.difficulty ?? "medium",
      marks: question.marks > 0 ? question.marks : 1,
      negativeMarks: 0,
      sourcePage: question.sourcePage ?? null,
      confidence: question.confidence ?? null,
      imageUrl: question.imageUrl ?? "",
    })),
  };

  const db = getDb();
  return db.transaction(async (tx) => insertTestShell(tx, userId, input, { status: "review" }));
}

function tagsFromTopics(topics: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];

  for (const part of topics.split(/[\n,;]+/)) {
    const tag = part.trim().replace(/\s+/g, " ").slice(0, 40);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= 10) break;
  }

  return tags;
}

export interface GeneratedTestOptions {
  subject: string;
  examType: string;
  durationMinutes: number;
  metadata: AiGenerationMetadata;
}

/** Persist a generated test directly into Review Studio as a private draft. */
export async function createTestFromGeneratedDocument(
  userId: string,
  document: GeneratedTestDocument,
  options: GeneratedTestOptions,
): Promise<CreatedTest> {
  const settings: TestSettings = {
    ...DEFAULT_TEST_SETTINGS,
    durationMinutes: options.durationMinutes,
  };

  const input: EditorTestInput = {
    title: document.title,
    description: document.description,
    examType: options.examType,
    subject: options.subject,
    difficulty:
      options.metadata.requestedDifficulty === "mixed"
        ? "medium"
        : options.metadata.requestedDifficulty,
    visibility: "private",
    rightsAttested: false,
    tags: tagsFromTopics(options.metadata.topics),
    settings,
    sections: [
      {
        key: "generated",
        title: "Questions",
        instructions: "",
        durationMinutes: null,
      },
    ],
    questions: document.questions.map((question, index) => ({
      key: `generated-${index}`,
      sectionKey: "generated",
      type: question.type,
      prompt: question.prompt,
      options: question.options,
      correctAnswer: question.correctAnswer,
      explanation: question.explanation,
      topic: question.topic,
      difficulty: question.difficulty,
      marks: question.marks,
      negativeMarks: 0,
      sourcePage: null,
      confidence: null,
      imageUrl: "",
    })),
  };

  const db = getDb();
  return db.transaction(async (tx) =>
    insertTestShell(tx, userId, input, {
      status: "review",
      aiGenerated: true,
      aiMetadata: options.metadata,
    }),
  );
}
